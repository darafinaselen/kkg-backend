const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const multer = require("multer");

const db = require("./models");
const app = express();
const port = 3002;

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const RAHASIA_TOKEN = "kkg_secret_key2025*&!@#";

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "public/uploads");
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname.replace(/\s/g, "_")); // Ganti spasi
  },
});

const dir = "public/uploads";
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const upload = multer({ storage: storage });

// === MIDDLEWARE ===
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/public", express.static(path.join(__dirname, "public")));

function checkAuth(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (token == null) {
    return res.sendStatus(401);
  }
  jwt.verify(token, RAHASIA_TOKEN, (err, admin) => {
    if (err) {
      return res.sendStatus(403);
    }
    req.admin = admin;
    next();
  });
}

// === ROUTES (API ENDPOINTS) ===
app.get("/api/test", (req, res) => {
  res.json({ message: "Halo dari KKG Backend!" });
});

/* * ========================================
 * API ENDPOINTS UNTUK GALERI
 * ========================================
 */

// 1. ENDPOINT UNTUK MENDAPATKAN SEMUA GAMBAR GALERI
app.get("/api/galeri", async (req, res) => {
  try {
    const semuaGambar = await db.Galeri.findAll({
      order: [["createdAt", "DESC"]],
    });
    res.json(semuaGambar);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Gagal mengambil data galeri", error: error.message });
  }
});

// 2. ENDPOINT UNTUK UPLOAD GAMBAR BARU
app.post(
  "/api/galeri",
  checkAuth,
  upload.single("imageFile"),
  async (req, res) => {
    try {
      const { imageCaption } = req.body;
      if (!req.file) {
        return res.status(400).json({ message: "File gambar tidak ditemukan" });
      }

      const imageUrl = `/public/uploads/${req.file.filename}`;
      const gambarBaru = await db.Galeri.create({
        url_gambar: imageUrl,
        keterangan: imageCaption,
      });

      res.status(201).json(gambarBaru);
    } catch (error) {
      res
        .status(500)
        .json({ message: "Gagal mengupload gambar", error: error.message });
    }
  }
);

app.post(
  "/api/tinymce-upload",
  checkAuth,
  upload.single("file"),
  (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "File tidak ditemukan" });
      }
      res.json({
        location: `/public/uploads/${req.file.filename}`,
      });
    } catch (error) {
      res
        .status(500)
        .json({ message: "Gagal upload file", error: error.message });
    }
  }
);

// 3. DELETE (HAPUS)
app.delete("/api/galeri/:id", checkAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const galeri = await db.Galeri.findByPk(id);
    if (!galeri) {
      return res.status(404).json({ message: "Data tidak ditemukan" });
    }
    const filePath = path.join(__dirname, galeri.url_gambar);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    await galeri.destroy();

    res.json({ message: "Gambar berhasil dihapus" });
  } catch (error) {
    res.status(500).json({ message: "Gagal menghapus", error: error.message });
  }
});

// 4. PUT (UPDATE/EDIT)
app.put(
  "/api/galeri/:id",
  checkAuth,
  upload.single("imageFile"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { imageCaption } = req.body;
      const galeri = await db.Galeri.findByPk(id);
      if (!galeri) {
        return res.status(404).json({ message: "Data tidak ditemukan" });
      }

      if (imageCaption) {
        galeri.keterangan = imageCaption;
      }

      if (req.file) {
        const oldFilePath = path.join(__dirname, galeri.url_gambar);
        if (fs.existsSync(oldFilePath)) {
          fs.unlinkSync(oldFilePath);
        }
        galeri.url_gambar = `/public/uploads/${req.file.filename}`;
      }
      await galeri.save();

      res.json({ message: "Data berhasil diupdate", data: galeri });
    } catch (error) {
      res.status(500).json({ message: "Gagal update", error: error.message });
    }
  }
);

/* * ========================================
 * API ENDPOINTS UNTUK BERITA
 * ========================================
 */

// 1. ENDPOINT UNTUK MEMBUAT BERITA BARU (dari create-news.html)
app.post(
  "/api/berita",
  checkAuth,
  upload.single("gambar_sampul"),
  async (req, res) => {
    try {
      const { judul, penulis, konten } = req.body;
      if (!req.file) {
        return res
          .status(400)
          .json({ message: "File gambar sampul wajib diisi" });
      }

      const imageUrl = `/public/uploads/${req.file.filename}`;

      const beritaBaru = await db.Berita.create({
        judul: judul,
        penulis: penulis,
        url_gambar: imageUrl,
        konten: konten,
      });

      res.status(201).json(beritaBaru);
    } catch (error) {
      res
        .status(500)
        .json({ message: "Gagal membuat berita", error: error.message });
    }
  }
);

// 2. ENDPOINT UNTUK MENDAPATKAN SEMUA BERITA (untuk news.html)
app.get("/api/berita", async (req, res) => {
  try {
    const semuaBerita = await db.Berita.findAll({
      order: [["createdAt", "DESC"]],
    });

    const beritaWithFullUrls = semuaBerita.map((berita) => {
      const fullImageUrl = berita.url_gambar.startsWith("http")
        ? berita.url_gambar
        : `http://localhost:3002${berita.url_gambar}`;

      return { ...berita.toJSON(), url_gambar: fullImageUrl };
    });

    res.json(beritaWithFullUrls);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Gagal mengambil data berita", error: error.message });
  }
});

// 3. ENDPOINT UNTUK MENDAPATKAN SATU BERITA SPESIFIK
app.get("/api/berita/:id", async (req, res) => {
  try {
    const idBerita = req.params.id;
    const berita = await db.Berita.findByPk(idBerita);

    if (berita) {
      const fullImageUrl = berita.url_gambar.startsWith("http")
        ? berita.url_gambar
        : `http://localhost:3002${berita.url_gambar}`;
      res.json({ ...berita.toJSON(), url_gambar: fullImageUrl });
    } else {
      res.status(404).json({ message: "Berita tidak ditemukan" });
    }
  } catch (error) {
    res
      .status(500)
      .json({ message: "Gagal mengambil detail berita", error: error.message });
  }
});

app.put(
  "/api/berita/:id",
  checkAuth,
  upload.single("gambar_sampul"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { judul, penulis, konten } = req.body;

      const berita = await db.Berita.findByPk(id);
      if (!berita) {
        return res.status(404).json({ message: "Berita tidak ditemukan" });
      }

      berita.judul = judul;
      berita.penulis = penulis;
      berita.konten = konten;

      if (req.file) {
        const fs = require("fs");
        const path = require("path");
        const oldPath = path.join(__dirname, berita.url_gambar);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);

        berita.url_gambar = `/public/uploads/${req.file.filename}`;
      }

      await berita.save();
      res.json({ message: "Berita berhasil diupdate", data: berita });
    } catch (error) {
      res
        .status(500)
        .json({ message: "Gagal update berita", error: error.message });
    }
  }
);

app.delete("/api/berita/:id", checkAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const berita = await db.Berita.findByPk(id);

    if (!berita) {
      return res.status(404).json({ message: "Berita tidak ditemukan" });
    }

    const fs = require("fs");
    const path = require("path");
    const filePath = path.join(__dirname, berita.url_gambar);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await berita.destroy();
    res.json({ message: "Berita berhasil dihapus" });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Gagal menghapus berita", error: error.message });
  }
});

/* * ========================================
 * API ENDPOINTS UNTUK ADMIN
 * ========================================
 */

// app.get("/api/admin/register-super-admin", async (req, res) => {
//   try {
//     const hashedPassword = await bcrypt.hash("admin-kkg-2025*", 10);
//     await db.Admin.create({
//       username: "admin",
//       password: hashedPassword,
//     });
//     res.send("Admin pertama berhasil dibuat!");
//   } catch (error) {
//     res.status(500).send(error.message);
//   }
// });

app.post("/api/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    const admin = await db.Admin.findOne({ where: { username: username } });
    if (!admin) {
      return res.status(401).json({ message: "Username tidak ditemukan" });
    }

    const isPasswordValid = await bcrypt.compare(password, admin.password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: "Password salah" });
    }

    const token = jwt.sign(
      { id: admin.id, username: admin.username },
      RAHASIA_TOKEN,
      { expiresIn: "8h" }
    );

    res.json({ message: "Login berhasil", token: token });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// === START SERVER ===
app.listen(port, () => {
  console.log(`🚀 Server kkg-backend berjalan di http://localhost:${port}`);
});
