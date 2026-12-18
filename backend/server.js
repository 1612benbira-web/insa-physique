require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const jwt = require('jsonwebtoken');

const { GridFSBucket, ObjectId } = mongoose.mongo;

const PORT = process.env.PORT || 4000;
const MONGODB_URI = process.env.MONGODB_URI;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const JWT_SECRET = process.env.JWT_SECRET;
const ORIGINS = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean);

for (const [k, v] of Object.entries({ MONGODB_URI, ADMIN_PASSWORD, JWT_SECRET })) {
  if (!v) {
    console.error(`Variable d'environnement manquante : ${k}`);
    process.exit(1);
  }
}

/* ---------- Référentiels ---------- */
const LEVELS = ['6eme', '5eme', '4eme', '3eme', 'seconde', 'premiere', 'terminale'];
const SECTIONS = ['classe', 'bfem', 'bac', 'concours'];
const SECTION_TYPES = {
  classe: ['examen', 'exercices', 'composition'],
  bfem: ['sujet', 'corrige', 'exercices'],
  bac: ['sujet', 'corrige', 'exercices'],
  concours: ['sujet', 'corrige', 'exercices'],
};
const ALL_TYPES = [...new Set(Object.values(SECTION_TYPES).flat())];
const SERIES = ['S1', 'S2', 'S3', 'S4', 'S5', 'Autre'];

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

/* ---------- Modèles ---------- */
const resourceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    section: { type: String, enum: SECTIONS, default: 'classe', index: true },
    level: {
      type: String,
      enum: LEVELS,
      index: true,
      required: function () {
        return this.section === 'classe';
      },
    },
    type: { type: String, required: true, enum: ALL_TYPES, index: true },
    serie: { type: String, enum: SERIES },
    concours: { type: String, trim: true, maxlength: 80 },
    year: { type: Number, min: 1990, max: 2100 },
    description: { type: String, trim: true, maxlength: 400, default: '' },
    fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
    fileName: { type: String, required: true },
    size: { type: Number, required: true },
    downloads: { type: Number, default: 0 },
  },
  { timestamps: true }
);
const Resource = mongoose.model('Resource', resourceSchema);

const profileSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    headline: { type: String, default: '', maxlength: 120 },
    bio: { type: String, default: '', maxlength: 3000 },
    phone: { type: String, default: '', maxlength: 40 },
    whatsapp: { type: String, default: '', maxlength: 20 },
    schedule: { type: String, default: '', maxlength: 200 },
    photoId: { type: mongoose.Schema.Types.ObjectId },
    photoType: { type: String },
    photoVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);
const Profile = mongoose.model('Profile', profileSchema);

let bucket;

/* ---------- App ---------- */
const app = express();
app.set('trust proxy', 1); // Render est derrière un proxy
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || ORIGINS.length === 0 || ORIGINS.includes(origin)) return cb(null, true);
      cb(bad('Origine non autorisée', 403));
    },
    exposedHeaders: ['Content-Disposition'],
  })
);
app.use(express.json({ limit: '50kb' }));

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    if (file.mimetype !== 'application/pdf') return cb(bad('Seuls les fichiers PDF sont acceptés'));
    cb(null, true);
  },
});

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype))
      return cb(bad('Seules les images JPG, PNG ou WebP sont acceptées'));
    cb(null, true);
  },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez dans quelques minutes.' },
});

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  try {
    jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Session expirée ou non autorisée' });
  }
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const validId = (id) => ObjectId.isValid(id) && String(new ObjectId(id)) === id;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function saveToGridFS(buffer, filename, contentType) {
  return new Promise((resolve, reject) => {
    const up = bucket.openUploadStream(filename, { contentType });
    up.on('error', reject);
    up.on('finish', () => resolve(up.id));
    up.end(buffer);
  });
}

function imageKind(b) {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

function publicShape(r) {
  return {
    id: r._id,
    title: r.title,
    section: r.section || 'classe',
    level: r.level || null,
    type: r.type,
    serie: r.serie || null,
    concours: r.concours || null,
    year: r.year || null,
    description: r.description,
    size: r.size,
    downloads: r.downloads,
    createdAt: r.createdAt,
  };
}

function profileShape(p) {
  return {
    headline: p?.headline || '',
    bio: p?.bio || '',
    phone: p?.phone || '',
    whatsapp: p?.whatsapp || '',
    schedule: p?.schedule || '',
    photo: p?.photoId ? `/api/profile/photo?v=${p.photoVersion || 0}` : null,
  };
}

/* ---------- Routes : général ---------- */
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.post('/api/auth/login', loginLimiter, (req, res) => {
  const { password } = req.body || {};
  if (typeof password !== 'string' || !crypto.timingSafeEqual(sha(password), sha(ADMIN_PASSWORD))) {
    return res.status(401).json({ error: 'Mot de passe incorrect' });
  }
  const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token });
});

/* ---------- Routes : ressources ---------- */
app.get(
  '/api/resources',
  wrap(async (req, res) => {
    const { section, level, type, serie, year, q } = req.query;
    const and = [];
    if (section === 'classe') and.push({ $or: [{ section: 'classe' }, { section: { $exists: false } }] });
    else if (SECTIONS.includes(section)) and.push({ section });
    if (LEVELS.includes(level)) and.push({ level });
    if (ALL_TYPES.includes(type)) and.push({ type });
    if (SERIES.includes(serie)) and.push({ serie });
    if (typeof year === 'string' && /^\d{4}$/.test(year)) and.push({ year: Number(year) });
    if (typeof q === 'string' && q.trim()) {
      const safe = q.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = { $regex: safe, $options: 'i' };
      and.push({ $or: [{ title: rx }, { concours: rx }, { description: rx }] });
    }
    const list = await Resource.find(and.length ? { $and: and } : {})
      .sort({ year: -1, createdAt: -1 })
      .limit(500);
    res.json(list.map(publicShape));
  })
);

app.get(
  '/api/resources/:id/file',
  wrap(async (req, res) => {
    if (!validId(req.params.id)) return res.status(404).json({ error: 'Introuvable' });
    const r = await Resource.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Introuvable' });
    const download = req.query.download === '1';
    if (download) Resource.updateOne({ _id: r._id }, { $inc: { downloads: 1 } }).catch(() => {});
    const safeName = r.fileName.replace(/[^\w.\- ]+/g, '_');
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': r.size,
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(r.fileName)}`,
      'Cache-Control': 'public, max-age=3600',
    });
    const stream = bucket.openDownloadStream(r.fileId);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  })
);

app.post(
  '/api/resources',
  requireAuth,
  uploadPdf.single('file'),
  wrap(async (req, res) => {
    const body = req.body || {};
    const section = SECTIONS.includes(body.section) ? body.section : 'classe';
    const title = str(body.title, 140);
    const type = body.type;
    const level = body.level;
    const serie = body.serie;
    const concours = str(body.concours, 80);

    if (!req.file) throw bad('Fichier PDF manquant');
    if (req.file.buffer.slice(0, 5).toString() !== '%PDF-') throw bad("Ce fichier n'est pas un PDF valide");
    if (!title) throw bad('Titre requis');
    if (!SECTION_TYPES[section].includes(type)) throw bad('Type invalide pour cette rubrique');
    if (section === 'classe' && !LEVELS.includes(level)) throw bad('Niveau invalide');
    if (section === 'bac' && serie && !SERIES.includes(serie)) throw bad('Série invalide');
    if (section === 'concours' && !concours) throw bad('Nom du concours requis');
    const yearNum = Number(body.year);
    const year = Number.isInteger(yearNum) && yearNum >= 1990 && yearNum <= 2100 ? yearNum : undefined;

    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const fileId = await saveToGridFS(req.file.buffer, originalName, 'application/pdf');

    try {
      const doc = await Resource.create({
        title,
        section,
        level: section === 'classe' ? level : undefined,
        type,
        serie: section === 'bac' && serie ? serie : undefined,
        concours: section === 'concours' ? concours : undefined,
        year,
        description: str(body.description, 400),
        fileId,
        fileName: originalName,
        size: req.file.size,
      });
      res.status(201).json(publicShape(doc));
    } catch (err) {
      await bucket.delete(fileId).catch(() => {});
      throw err;
    }
  })
);

app.delete(
  '/api/resources/:id',
  requireAuth,
  wrap(async (req, res) => {
    if (!validId(req.params.id)) return res.status(404).json({ error: 'Introuvable' });
    const r = await Resource.findByIdAndDelete(req.params.id);
    if (!r) return res.status(404).json({ error: 'Introuvable' });
    await bucket.delete(r.fileId).catch(() => {});
    res.json({ ok: true });
  })
);

/* ---------- Routes : profil du professeur ---------- */
app.get(
  '/api/profile',
  wrap(async (req, res) => {
    res.json(profileShape(await Profile.findOne({ key: 'main' })));
  })
);

app.get(
  '/api/profile/photo',
  wrap(async (req, res) => {
    const p = await Profile.findOne({ key: 'main' });
    if (!p || !p.photoId) return res.status(404).json({ error: 'Aucune photo' });
    res.set({ 'Content-Type': p.photoType || 'image/jpeg', 'Cache-Control': 'public, max-age=86400' });
    const stream = bucket.openDownloadStream(p.photoId);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  })
);

app.put(
  '/api/profile',
  requireAuth,
  wrap(async (req, res) => {
    const b = req.body || {};
    const set = {
      headline: str(b.headline, 120),
      bio: str(b.bio, 3000),
      phone: str(b.phone, 40).replace(/[^\d+ ]/g, ''),
      whatsapp: str(b.whatsapp, 20).replace(/\D/g, ''),
      schedule: str(b.schedule, 200),
    };
    const p = await Profile.findOneAndUpdate({ key: 'main' }, { $set: set }, { upsert: true, returnDocument: 'after' });
    res.json(profileShape(p));
  })
);

app.put(
  '/api/profile/photo',
  requireAuth,
  uploadImage.single('photo'),
  wrap(async (req, res) => {
    if (!req.file) throw bad('Image manquante');
    const kind = imageKind(req.file.buffer);
    if (!kind) throw bad("Ce fichier n'est pas une image valide");
    const newId = await saveToGridFS(req.file.buffer, 'photo-professeur', kind);
    const old = await Profile.findOneAndUpdate(
      { key: 'main' },
      { $set: { photoId: newId, photoType: kind, photoVersion: Date.now() } },
      { upsert: true, returnDocument: 'before' }
    );
    if (old && old.photoId) await bucket.delete(old.photoId).catch(() => {});
    res.json(profileShape(await Profile.findOne({ key: 'main' })));
  })
);

app.delete(
  '/api/profile/photo',
  requireAuth,
  wrap(async (req, res) => {
    const old = await Profile.findOneAndUpdate(
      { key: 'main' },
      { $unset: { photoId: '', photoType: '' }, $set: { photoVersion: Date.now() } },
      { returnDocument: 'before' }
    );
    if (old && old.photoId) await bucket.delete(old.photoId).catch(() => {});
    res.json(profileShape(await Profile.findOne({ key: 'main' })));
  })
);

/* ---------- Erreurs ---------- */
app.use((req, res) => res.status(404).json({ error: 'Route introuvable' }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Fichier trop lourd' : err.message;
    return res.status(400).json({ error: msg });
  }
  if (err.name === 'ValidationError') return res.status(400).json({ error: err.message });
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Erreur serveur' });
});

/* ---------- Démarrage ---------- */
mongoose
  .connect(MONGODB_URI)
  .then(() => {
    bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'pdfs' });
    app.listen(PORT, () => console.log(`API prête sur le port ${PORT}`));
  })
  .catch((err) => {
    console.error('Connexion MongoDB impossible :', err.message);
    process.exit(1);
  });
