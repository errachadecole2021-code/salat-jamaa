// يُشغَّل من GitHub Actions: يرسل تذكير الفجر أو المساء لمن فعّل الإشعارات ولم يسجّل بعد.
const admin = require('firebase-admin');

const kind = process.env.REMIND_KIND; // fajr | night
if (!['fajr', 'night'].includes(kind)) { console.error('REMIND_KIND must be fajr or night'); process.exit(1); }

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();

// اليوم المنطقي: لاغوس UTC+1 وينتهي 00:30 => تاريخ (الآن + 30 دقيقة) بتوقيت UTC
const day = new Date(Date.now() + 30 * 60 * 1000).toISOString().slice(0, 10);

const MSG = {
  fajr: { title: 'صلاة الفجر', body: 'سجّل صلاة الفجر في المتابعة بعد أن تصليها مع الجماعة.' },
  night: { title: 'صلاتا المغرب والعشاء', body: 'لا تنسَ تسجيل صلاتَي المغرب والعشاء قبل نهاية اليوم.' }
};
const needed = kind === 'fajr' ? ['fajr'] : ['maghrib', 'isha'];

(async () => {
  const tokSnap = await db.collection('pushTokens').get();
  if (tokSnap.empty) { console.log('no tokens'); return; }

  const byUid = {};
  tokSnap.docs.forEach(d => { const uid = d.data().uid; (byUid[uid] = byUid[uid] || []).push(d.id); });
  const uids = Object.keys(byUid);

  const logRefs = uids.map(u => db.collection('logs').doc(u + '_' + day));
  const logSnaps = await db.getAll(...logRefs);

  const targets = [];
  let skipped = 0;
  logSnaps.forEach((snap, i) => {
    const l = snap.exists ? snap.data() : {};
    const done = needed.every(p => !!l[p]);
    if (done) { skipped++; return; }
    targets.push(...byUid[uids[i]]);
  });

  console.log(`day=${day} kind=${kind} users=${uids.length} skipped(already logged)=${skipped} tokens=${targets.length}`);
  if (!targets.length) return;

  let ok = 0, fail = 0;
  for (let i = 0; i < targets.length; i += 500) {
    const chunk = targets.slice(i, i + 500);
    const res = await admin.messaging().sendEachForMulticast({
      tokens: chunk,
      data: { ...MSG[kind], url: './' },
      webpush: { headers: { Urgency: 'high', TTL: '7200' } },
      android: { priority: 'high' }
    });
    ok += res.successCount; fail += res.failureCount;
    const dead = [];
    res.responses.forEach((r, j) => {
      const c = r.error && r.error.code;
      if (c === 'messaging/registration-token-not-registered' || c === 'messaging/invalid-registration-token') dead.push(chunk[j]);
      else if (r.error) console.log('error:', c);
    });
    await Promise.all(dead.map(t => db.collection('pushTokens').doc(t).delete()));
    if (dead.length) console.log('removed dead tokens:', dead.length);
  }
  console.log(`sent ok=${ok} failed=${fail}`);
})().catch(e => { console.error(e); process.exit(1); });
