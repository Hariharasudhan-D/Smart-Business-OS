"""Explicit business data catalog. No model-supplied SQL or connection details."""
import os
from pathlib import Path
from urllib.parse import urlsplit

import psycopg
from dotenv import dotenv_values
from langchain_core.tools import tool
from psycopg import sql
from psycopg.rows import dict_row


FIELDS = {
    'customers': 'id name phone email address created_at',
    'sellers': 'id name phone email address gstin created_at',
    'products': 'id name kind unit qty reorder_level cost_price selling_price created_at',
    'sales': 'id invoice_no customer_id sale_date paid_on subtotal discount total payment_mode delivery_type delivery_charge created_at',
    'sale_items': 'sale_id product_id qty price discount amount unit',
    'purchases': 'id supplier invoice_no purchase_date subtotal tax_rate tax total created_at',
    'purchase_items': 'purchase_id product_id qty unit_cost',
    'users': 'id name phone email role email_verified created_at',
    'cakes': 'id name description category price available created_at',
    'closed_dates': 'id closed_on reason',
    'custom_requests': 'id user_id status flavour weight occasion description budget needed_date quoted_price admin_reply created_at',
    'orders': 'id user_id delivery_date time_slot status total delivery_type address phone note payment_method created_at',
    'order_items': 'id order_id cake_id cake_name quantity price',
    'reviews': 'id user_id cake_id cake_name rating comment created_at',
}
SHOP = {'customers', 'sellers', 'products', 'sales', 'sale_items', 'purchases', 'purchase_items'}
CATALOG = '\n'.join(f'{name}: {fields}' for name, fields in FIELDS.items())


def configured():
    return bool(os.getenv('CHAT_DATABASE_URL') or os.getenv('CHAT_USE_LOCAL_BACKEND_DB') == '1')


def connection():
    dsn = os.getenv('CHAT_DATABASE_URL')
    options = {}
    if not dsn:
        if os.getenv('CHAT_USE_LOCAL_BACKEND_DB') != '1' or os.getenv('VERCEL'):
            raise ValueError('Database access is not configured.')
        env = dotenv_values(Path(__file__).resolve().parents[1] / 'backend' / '.env', interpolate=False)
        url = urlsplit(env['DB_URL'].removeprefix('jdbc:'))
        options = dict(host=url.hostname, port=url.port, dbname=url.path[1:],
                       user=env['DB_USERNAME'], password=env['DB_PASSWORD'])
    return psycopg.connect(dsn or '', **options, sslmode='require', connect_timeout=8, row_factory=dict_row)


def build_query(table, fields, search, match_field, match_value, sort_by, descending, page, low_stock):
    if table not in FIELDS or not 0 <= page <= 1000000 or max(len(search), len(match_value)) > 200:
        raise ValueError('Check table, search length and page.')
    allowed = FIELDS[table].split()
    selected = fields.split() or allowed
    if not set(selected + [match_field or allowed[0], sort_by or allowed[0]]) <= set(allowed):
        raise ValueError('Choose columns from ' + FIELDS[table])
    if bool(match_field) != bool(match_value):
        raise ValueError('Include both match_field and match_value.')
    conditions, params = [], []
    if match_field:
        conditions.append(sql.SQL('lower({}::text) = lower(%s)').format(sql.Identifier(match_field)))
        params.append(match_value)
    if search:
        conditions.append(sql.SQL('(') + sql.SQL(' OR ').join(
            sql.SQL('strpos(lower({}::text),lower(%s))>0').format(sql.Identifier(col)) for col in allowed
        ) + sql.SQL(')'))
        params.extend([search] * len(allowed))
    if low_stock:
        if table != 'products':
            raise ValueError('Low stock applies to products only.')
        conditions.append(sql.SQL('qty <= reorder_level'))
    relation = sql.Identifier('os' if table in SHOP else 'public', table)
    where = sql.SQL(' AND ').join(conditions) if conditions else sql.SQL('TRUE')
    keys = allowed if table in ('sale_items', 'purchase_items') else ['id']
    order = sql.SQL('{} {} NULLS LAST, {}').format(
        sql.Identifier(sort_by or allowed[0]), sql.SQL('DESC' if descending else 'ASC'),
        sql.SQL(', ').join(map(sql.Identifier, keys)))
    query = sql.SQL('SELECT {}, count(*) OVER() AS matching_rows FROM {} WHERE {} ORDER BY {} LIMIT 10 OFFSET %s').format(
        sql.SQL(', ').join(map(sql.Identifier, selected)), relation, where, order)
    return query, [*params, page * 10]


def retrieve(query, params):
    with connection() as conn:
        conn.read_only = True
        conn.execute("SET LOCAL statement_timeout = '6s'")
        if conn.execute('SHOW transaction_read_only').fetchone()['transaction_read_only'] != 'on':
            raise RuntimeError('Read-only transaction required')
        rows = conn.execute(query, params).fetchall()
        for row in rows:
            for key, value in row.items():
                if isinstance(value, str) and len(value) > 500:
                    row[key] = value[:500] + '…'
        return rows


@tool
def read_records(table: str, fields: list[str] = [], search: str = '', match_field: str = '',
                 match_value: str = '', sort_by: str = '', descending: bool = False,
                 page: int = 0, low_stock: bool = False) -> dict:
    """Read shop or website records. Use a list of fields from catalog, literal substring search or exact match_field and match_value. Sort by one column. Ten rows per page starting at zero. matching_rows counts all matches. low_stock selects products at or below reorder level."""
    query, params = build_query(table, ' '.join(fields), search, match_field, match_value, sort_by, descending, page, low_stock)
    rows = retrieve(query, params)
    return {'table': table, 'page': page, 'rows': rows}
