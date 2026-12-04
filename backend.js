// Camada de acesso a dados (Firebase Auth + Firestore + Cloud Messaging).
// Todas as telas usam somente estas funções — nada é gravado no navegador como banco de dados.
import * as fb from './fb.js';

const cfg = self.FIREBASE_CONFIG || {};
export const configurado = !!(cfg.apiKey && !String(cfg.apiKey).includes('COLE_AQUI'));

let app, auth, db;
if (configurado) {
  app = fb.initializeApp(cfg);
  auth = fb.getAuth(app);
  try {
    db = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
  } catch (e) {
    db = fb.initializeFirestore(app, {});
  }
}

// ---------- utilidades de conversão ----------
function converter(v) {
  if (v instanceof fb.Timestamp) return v.toDate();
  if (Array.isArray(v)) return v.map(converter);
  if (v && typeof v === 'object' && v.constructor === Object) {
    const o = {}; for (const k in v) o[k] = converter(v[k]); return o;
  }
  return v;
}
const snapDoc = s => (s.exists() ? { id: s.id, ...converter(s.data({ serverTimestamps: 'estimate' })) } : null);
const ref = caminho => fb.doc(db, ...caminho.split('/'));
function montarConsulta(colecao, opts = {}) {
  const partes = [];
  (opts.where || []).forEach(([c, op, v]) => partes.push(fb.where(c, op, v)));
  if (opts.orderBy) partes.push(fb.orderBy(opts.orderBy[0], opts.orderBy[1] || 'asc'));
  if (opts.limit) partes.push(fb.limit(opts.limit));
  return fb.query(fb.collection(db, ...colecao.split('/')), ...partes);
}

// ---------- API pública ----------
export const agora = () => fb.serverTimestamp();
export const incrementar = n => fb.increment(n);
export const novoId = colecao => fb.doc(fb.collection(db, ...colecao.split('/'))).id;

export async function obter(caminho) { return snapDoc(await fb.getDoc(ref(caminho))); }
export async function listar(colecao, opts) {
  const s = await fb.getDocs(montarConsulta(colecao, opts));
  return s.docs.map(snapDoc);
}
export function ouvir(colecao, opts, cb, erro) {
  return fb.onSnapshot(montarConsulta(colecao, opts), s => cb(s.docs.map(snapDoc)), e => { console.error(colecao, e); erro && erro(e); });
}
export function ouvirDoc(caminho, cb, erro) {
  return fb.onSnapshot(ref(caminho), s => cb(snapDoc(s)), e => { console.error(caminho, e); erro && erro(e); });
}
export function lote() {
  const b = fb.writeBatch(db);
  return {
    set(c, d, merge) { b.set(ref(c), d, merge ? { merge: true } : {}); return this; },
    update(c, d) { b.update(ref(c), d); return this; },
    delete(c) { b.delete(ref(c)); return this; },
    commit: () => b.commit()
  };
}
export function transacao(fn) {
  return fb.runTransaction(db, async t => fn({
    get: async c => snapDoc(await t.get(ref(c))),
    set: (c, d, merge) => t.set(ref(c), d, merge ? { merge: true } : {}),
    update: (c, d) => t.update(ref(c), d)
  }));
}

// ---------- Autenticação ----------
export function aoMudarUsuario(cb) { return fb.onAuthStateChanged(auth, cb); }
export const entrar = (email, senha) => fb.signInWithEmailAndPassword(auth, email, senha);
export const sair = () => fb.signOut(auth);
export const redefinirSenha = email => fb.sendPasswordResetEmail(auth, email);
export const criarConta = (email, senha) => fb.createUserWithEmailAndPassword(auth, email, senha);
export const usuarioAtual = () => auth && auth.currentUser;
export const trocarSenha = nova => fb.updatePassword(auth.currentUser, nova);
// Cria login para outro usuário sem desconectar a administradora (instância secundária)
export async function criarLoginDeOutroUsuario(email, senha) {
  const sec = fb.initializeApp(cfg, 'secundario-' + Date.now());
  try {
    const a2 = fb.getAuth(sec);
    const r = await fb.createUserWithEmailAndPassword(a2, email, senha);
    await fb.signOut(a2);
    return r.user.uid;
  } finally { await fb.deleteApp(sec); }
}
