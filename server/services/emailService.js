// SMTPEmailService: sends emails with Nodemailer.
//
// While building/testing (no SMTP settings in .env) every email is saved in a local
// TEST MAILBOX folder instead of being sent. The admin can read these emails in the
// Admin Panel -> "Test mailbox" tab. When SMTP_USER / SMTP_PASS are set (for example a
// free Gmail account with an App Password) real emails are sent.
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const { t } = require('../utils/i18n');

const OUTBOX = path.join(__dirname, '..', '..', 'test-mailbox');
let transporter;

function isRealSmtp() {
  return !!(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (transporter) return transporter;
  if (isRealSmtp()) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function htmlBody(lang, paragraphs) {
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  const ps = paragraphs.filter(Boolean).map(p => `<p style="margin:0 0 12px">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
  return `<div dir="${dir}" style="font-family:Arial,Tahoma,sans-serif;max-width:560px;margin:auto;border:1px solid #dde3ee;border-radius:10px;overflow:hidden">
  <div style="background:#1F3864;color:#fff;padding:14px 18px;font-weight:bold">${escapeHtml(t(lang, 'email_footer'))}</div>
  <div style="padding:18px;color:#1b2333;font-size:15px;line-height:1.6">${ps}</div></div>`;
}

async function send({ to, subject, paragraphs, lang = 'en' }) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'Smart Travel Planner <no-reply@smart-travel.local>';
  const mail = { from, to, subject, text: paragraphs.filter(Boolean).join('\n\n'), html: htmlBody(lang, paragraphs) };
  try {
    const info = await getTransporter().sendMail(mail);
    if (!isRealSmtp()) {
      fs.mkdirSync(OUTBOX, { recursive: true });
      const file = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`;
      fs.writeFileSync(path.join(OUTBOX, file), JSON.stringify({ ...mail, sent_at: new Date().toISOString() }, null, 2));
    }
    return { ok: true, id: info.messageId };
  } catch (err) {
    console.error('[email] failed to send:', err.message);
    return { ok: false, error: err.message };
  }
}

function listTestMailbox(limit = 50) {
  if (!fs.existsSync(OUTBOX)) return [];
  return fs.readdirSync(OUTBOX).filter(f => f.endsWith('.json')).sort().reverse().slice(0, limit)
    .map(f => { try { return JSON.parse(fs.readFileSync(path.join(OUTBOX, f), 'utf8')); } catch { return null; } })
    .filter(Boolean);
}

module.exports = { send, isRealSmtp, listTestMailbox };
