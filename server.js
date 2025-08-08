// server.js — minimal Express proxy using @ilovepdf/ilovepdf-nodejs
require('dotenv').config();
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const Ilovepdf = require('@ilovepdf/ilovepdf-nodejs').default;

const app = express();
const upload = multer({ dest: 'uploads/' });
const port = process.env.PORT || 3000;

// init ilovepdf client (SDK manages auth with your keys)
const ilovepdf = new Ilovepdf({
  publicKey: process.env.ILOVEPDF_PUBLIC,
  secretKey: process.env.ILOVEPDF_SECRET
});

/*
  Endpoints:
   - POST /api/compress   -> compress PDF(s)
   - POST /api/merge      -> merge multiple PDFs
   - POST /api/pdf-to-word-> convert PDF -> docx
   - POST /api/word-to-pdf-> convert docx -> pdf
  Each endpoint accepts files via form-data field named "files" (multiple allowed).
  Responses: attaches resulting file as download (Content-Disposition).
*/

function sendFileAndCleanup(res, localPath, filename){
  res.download(localPath, filename, (err) => {
    try { fs.unlinkSync(localPath); } catch(e){ /* ignore */ }
  });
}

app.post('/api/compress', upload.array('files'), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files' });

    const task = ilovepdf.newTask('compress'); // tool name: compress
    await task.start();

    // upload each file
    for (const f of req.files) {
      await task.addFile(f.path, f.originalname);
    }

    // optional: set compression level; using default (you can adjust)
    await task.process({ level: 'recommended' });

    // download result to temp
    const outPath = path.join('outputs', `compress_${Date.now()}.zip`);
    if (!fs.existsSync('outputs')) fs.mkdirSync('outputs');

    await task.download(outPath);

    // cleanup uploaded files
    req.files.forEach(f => { try { fs.unlinkSync(f.path); } catch(e){} });

    // send file back
    sendFileAndCleanup(res, outPath, 'compressed_result.zip');
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Processing error' });
  }
});

app.post('/api/merge', upload.array('files'), async (req, res) => {
  try {
    if (!req.files || req.files.length < 2) return res.status(400).json({ error: 'Need 2+ PDF files to merge' });

    const task = ilovepdf.newTask('merge');
    await task.start();

    for (const f of req.files) {
      await task.addFile(f.path, f.originalname);
    }

    await task.process(); // default options

    const outPath = path.join('outputs', `merge_${Date.now()}.zip`);
    if (!fs.existsSync('outputs')) fs.mkdirSync('outputs');
    await task.download(outPath);

    req.files.forEach(f => { try { fs.unlinkSync(f.path); } catch(e){} });
    sendFileAndCleanup(res, outPath, 'merged_result.zip');
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Processing error' });
  }
});

app.post('/api/pdf-to-word', upload.array('files'), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files' });

    const task = ilovepdf.newTask('pdf_to_word'); // tool id depends on SDK naming
    await task.start();

    for (const f of req.files) {
      await task.addFile(f.path, f.originalname);
    }

    // include OCR option? (optional) - omitted here
    await task.process();

    const outPath = path.join('outputs', `pdf2word_${Date.now()}.zip`);
    if (!fs.existsSync('outputs')) fs.mkdirSync('outputs');
    await task.download(outPath);

    req.files.forEach(f => { try { fs.unlinkSync(f.path); } catch(e){} });
    sendFileAndCleanup(res, outPath, 'pdf_to_word_result.zip');
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Processing error' });
  }
});

app.post('/api/word-to-pdf', upload.array('files'), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files' });

    const task = ilovepdf.newTask('office_to_pdf'); // check SDK naming (office->pdf)
    await task.start();

    for (const f of req.files) {
      await task.addFile(f.path, f.originalname);
    }

    await task.process();

    const outPath = path.join('outputs', `word2pdf_${Date.now()}.zip`);
    if (!fs.existsSync('outputs')) fs.mkdirSync('outputs');
    await task.download(outPath);

    req.files.forEach(f => { try { fs.unlinkSync(f.path); } catch(e){} });
    sendFileAndCleanup(res, outPath, 'word_to_pdf_result.zip');
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Processing error' });
  }
});

app.listen(port, () => console.log(`iLovePDF proxy listening on http://localhost:${port}`));
