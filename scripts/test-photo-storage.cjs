// Uses ignored development credentials; uploads only temporary files and removes them.
require('./register-typescript.cjs');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
const { createMediaRepository } = require('../src/repositories/media.ts');
const { createOwnerRepository } = require('../src/repositories/owner.ts');
process.loadEnvFile('.env.local');
process.loadEnvFile('.env.auth-test.local');
async function verify(owner) {
  const client = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } });
  let path;
  const bucket = owner ? 'item-images' : 'avatars';
  try {
    const prefix = owner ? 'FITORA_OWNER_TEST_' : 'FITORA_TEST_';
    const login = await client.auth.signInWithPassword({ email: process.env[prefix + 'EMAIL'], password: process.env[prefix + 'PASSWORD'] });
    assert.ok(!login.error, login.error?.message);
    let folder = login.data.user.id;
    if (owner) {
      const shop = await client.from('shops').select('shop_id').eq('owner_id', folder).limit(1).single();
      assert.ok(!shop.error, shop.error?.message);
      folder = shop.data.shop_id;
    }
    path = folder + '/' + randomUUID() + '.png';
    const file = fs.readFileSync('tests/fixtures/photo.png');
    const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    if (owner) await createOwnerRepository(client).uploadPhoto(path, data, 'image/png');
    else await createMediaRepository(client).upload(bucket, path, data, 'image/png');
    const url = owner ? client.storage.from(bucket).getPublicUrl(path).data.publicUrl
      : await createMediaRepository(client).url(bucket, path);
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), file);
    console.log('PASS ' + bucket + ': real authenticated upload and byte-for-byte download');
  } finally {
    if (path) {
      const result = await client.storage.from(bucket).remove([path]);
      assert.ok(!result.error, result.error?.message);
    }
    await client.auth.signOut({ scope: 'local' });
  }
}
(async () => { await verify(false); await verify(true); })().catch(e => { console.error(e.message); process.exitCode = 1; });
