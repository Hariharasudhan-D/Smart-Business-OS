import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { currentChatToken } from './api';
import { colors } from './theme';

const endpoint = process.env.EXPO_PUBLIC_CHAT_URL || 'https://smart-business-os-kbgd.vercel.app';
const labels = { get_business_summary: 'Business report', find_sales: 'Sales', find_purchases: 'Purchases', rank_buyers: 'Buyer ranking · Sales' };

async function ask(question, messages, token) {
  if (!endpoint) throw new Error('The shop AI service URL has not been configured.');
  if (!token) throw new Error('Please sign in again.');
  const history = messages.slice(-12).map(({ role, content }) => ({ role, content: content.slice(0, 1000) }));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 160000);
  try {
    const res = await fetch(endpoint.replace(/\/$/, '') + '/api/chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.answer) throw new Error(data.message || 'Shop AI is unavailable. Please retry.');
    const sources = (data.sources || []).map(s => s.tool === 'read_records'
      ? 'Database · ' + s.table.replace(/_/g, ' ') + ' · Page ' + (s.page + 1)
      : labels[s.tool] + ' · ' + s.from + ' – ' + s.to);
    return { role: 'assistant', content: data.answer, blocks: data.blocks, source: [...new Set(sources)].join('\n') || 'No shop report used' };
  } finally {
    clearTimeout(timer);
  }
}

const prompts = ['What were sales today?', 'Show purchases this month', 'Compare profit this month and last month'];

export default function ShopChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const scroll = useRef(null);

  async function send(text) {
    const question = text.trim();
    if (!question || pending) return;
    setPending(question);
    setError('');
    setDraft('');
    try {
      const answer = await ask(question, messages, currentChatToken());
      setMessages([...messages.slice(-38), { role: 'user', content: question }, answer]);
    } catch (err) {
      setError(err.name === 'AbortError' ? 'Request timed out. Please retry.' : err.message);
      setDraft(question);
    } finally {
      setPending('');
    }
  }

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Shop AI" style={styles.button} onPress={() => setOpen(true)}>
        <Ionicons name="chatbubble-ellipses" size={22} color="#fff" />
        <Text style={{ color: '#fff', fontWeight: '700' }}>Shop AI</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.fill}>
          <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.row}>
              <Text style={[styles.title, { flex: 1 }]}>Shop AI</Text>
              <Pressable accessibilityLabel="Close chat" hitSlop={10} onPress={() => setOpen(false)}>
                <Ionicons name="close" size={26} />
              </Pressable>
            </View>
            <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.thread}
              onContentSizeChange={() => scroll.current?.scrollToEnd()}>
              {!messages.length && !pending && <>
                <Text>Ask about your sales, purchases or profit.</Text>
                {prompts.map(p => <Pressable key={p} style={styles.bubble} onPress={() => send(p)}><Text style={styles.title}>{p}</Text></Pressable>)}
              </>}
              {messages.map((m, i) => (
                <View key={i} style={[styles.bubble, m.role === 'user' && styles.mine]}>
                  {m.blocks?.length ? m.blocks.map((block, j) => block.fields ? (
                    <View key={j} style={styles.record}>
                      <Text selectable style={styles.title}>{block.rank ? '#' + block.rank + '  ' : ''}{block.title}</Text>
                      {block.fields.map(([label, value], k) => (
                        <View key={k} style={styles.field}>
                          <Text style={{ flex: 2, color: colors.muted }}>{label}</Text>
                          <Text selectable style={[{ flex: 3, textAlign: 'right' }, value.includes('₹') && styles.title]}>{value}</Text>
                        </View>
                      ))}
                    </View>
                  ) : <Text selectable key={j} style={{ lineHeight: 22, marginVertical: 3 }}>{block.text}</Text>)
                    : <Text selectable style={{ lineHeight: 22 }}>{m.content}</Text>}
                  {!!m.source && <Text style={styles.source}>{m.source}</Text>}
                </View>
              ))}
              {!!pending && <><Text style={styles.mine}>{pending}</Text><Text>Checking…</Text></>}
              {!!error && <Text accessibilityRole="alert" style={{ color: '#ac2020' }}>{error}</Text>}
            </ScrollView>
            <View style={styles.row}>
              <TextInput style={styles.input} value={draft} onChangeText={setDraft} maxLength={2000}
                placeholder="Ask about your shop…" editable={!pending} returnKeyType="send" onSubmitEditing={() => send(draft)} />
              <Pressable accessibilityLabel="Send question" hitSlop={8} disabled={!!pending || !draft.trim()} onPress={() => send(draft)}>
                <Ionicons name="send" size={24} color={pending || !draft.trim() ? colors.muted : colors.primary} />
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  record: { backgroundColor: colors.primarySoft, padding: 12, gap: 10, marginVertical: 6, borderRadius: 12 },
  field: { flexDirection: 'row', gap: 8, borderTopWidth: 1, borderColor: colors.line, paddingTop: 6 },
  fill: { flex: 1, backgroundColor: colors.bg },
  button: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 5, minHeight: 50, backgroundColor: colors.primaryDark, borderRadius: 12 },
  title: { fontWeight: '600', color: colors.primaryDark },
  row: { backgroundColor: colors.card, padding: 16, gap: 14, flexDirection: 'row', alignItems: 'center' },
  thread: { padding: 16, gap: 12 },
  bubble: { backgroundColor: colors.card, borderRadius: 14, padding: 14, maxWidth: '95%' },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primarySoft, padding: 12, borderRadius: 14 },
  source: { color: colors.muted, fontSize: 12, marginTop: 8 },
  input: { flex: 1, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 12 },
});
