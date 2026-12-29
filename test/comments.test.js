// Commentaires Facebook : brouillons de réponse puis envoi. fetch est simulé, rien ne part sur Internet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool, q, one, many, migrate } from '../src/db.js';

const realFetch = globalThis.fetch;
const sent = []; const prompts = [];
let fail = false;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

before(async () => {
  await migrate();
  await q(`DELETE FROM bureau_drafts WHERE kind='reply_fb'`);
  Object.assign(process.env, { META_FB_PAGE_ID: '100', META_FB_PAGE_TOKEN: 'x', GROQ_API_KEY: 'k' });
  globalThis.fetch = async (url, opt = {}) => {
    const u = new URL(String(url));
    if (u.hostname === 'api.groq.com') { prompts.push(JSON.parse(opt.body).messages); return json({ choices: [{ message: { content: 'Marhbé bik !' } }] }); }
    if (u.pathname.endsWith('/feed')) return json({ data: [{ id: '100_1', message: 'post', comments: { data: [
      { id: '1_11', message: 'Kifech nhot annonce ?', from: { id: '7', name: 'Ali' } },
      { id: '1_12', message: 'réponse de la page', from: { id: '100' } },
      { id: '1_13', message: 'déjà traité', from: { id: '8' }, comments: { data: [{ from: { id: '100' } }] } },
    ] } }] });
    if (opt.method === 'POST') { if (fail) return json({ error: { message: 'refus' } }, 400); sent.push([u.pathname, JSON.parse(opt.body)]); return json({ id: '1_99' }); }
    throw new Error('appel inattendu ' + u.pathname);
  };
});
after(async () => {
  globalThis.fetch = realFetch;
  for (const k of ['META_FB_PAGE_ID', 'META_FB_PAGE_TOKEN', 'GROQ_API_KEY']) delete process.env[k];
  await pool.end();
});

test('un seul brouillon par nouveau commentaire, en attente, sans rien envoyer', async () => {
  const { draftCommentReplies } = await import('../src/bureau.js');
  assert.deepEqual(await draftCommentReplies(), { ok: true, drafted: 1, remaining: 0 });
  assert.deepEqual(await draftCommentReplies(), { ok: true, drafted: 0, remaining: 0 });
  const rows = await many(`SELECT status, body, meta FROM bureau_drafts WHERE kind='reply_fb'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'pending');
  assert.equal(rows[0].meta.commentId, '1_11');
  assert.equal(prompts.length, 1);
  assert.equal(sent.length, 0);
});

test('réponse envoyée sous le bon commentaire, une seule fois, réessai possible après échec', async () => {
  const { replyToComment } = await import('../src/meta.js');
  const { id } = await one(`SELECT id::int FROM bureau_drafts WHERE kind='reply_fb'`);
  const arg = { draftId: id, commentId: '1_11', text: 'Marhbé bik !' };
  assert.equal((await replyToComment({ ...arg, commentId: '../me' })).error, 'bad_comment');
  fail = true; assert.equal((await replyToComment(arg)).error, 'refus'); fail = false;
  assert.equal((await replyToComment(arg)).ok, true);
  assert.equal((await replyToComment(arg)).error, 'already_sent');
  assert.equal(sent.length, 1);
  assert.match(sent[0][0], /\/1_11\/comments$/);
  assert.deepEqual(sent[0][1], { message: 'Marhbé bik !' });
});
