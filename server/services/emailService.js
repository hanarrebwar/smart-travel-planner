// SMTPEmailService: sends emails with Nodemailer.
//
// While building/testing (no SMTP settings in .env) every email is saved in the
// email_log table (TEST MAILBOX) instead of being sent. The admin can read these emails in the
// Admin Panel -> "Test mailbox" tab. When SMTP_USER / SMTP_PASS are set (for example a
// free Gmail account with an App Password) real emails are sent.
const nodemailer = require('nodemailer');
const { t } = require('../utils/i18n');

const { query } = require('../config/db');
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
      await query('INSERT INTO email_log (to_address, subject, body_html) VALUES (?, ?, ?)', [to, subject.slice(0, 255), mail.html]);
    }
    return { ok: true, id: info.messageId };
  } catch (err) {
    console.error('[email] failed to send:', err.message);
    return { ok: false, error: err.message };
  }
}

async function listTestMailbox(limit = 50) {
  const rows = await query(`SELECT to_address, subject, body_html, sent_at FROM email_log ORDER BY email_id DESC LIMIT ${Number(limit)}`);
  return rows.map(r => ({ to: r.to_address, subject: r.subject, html: r.body_html, sent_at: r.sent_at }));
}

module.exports = { send, isRealSmtp, listTestMailbox };
