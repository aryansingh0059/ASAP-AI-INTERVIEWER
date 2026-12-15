import React, { useRef, useState } from 'react';
import emailjs from '@emailjs/browser';
import { useNavigate } from 'react-router-dom';
import LOGO from '../assets/logo.svg';
import {
  LuArrowLeft,
  LuMail,
  LuUser,
  LuMessageSquare,
  LuSend,
  LuCircleCheck,
  LuLoaderCircle,
  LuBrainCircuit,
  LuGlobe,
} from 'react-icons/lu';
import { FaGithub, FaLinkedinIn } from 'react-icons/fa';

const SERVICE_ID  = import.meta.env.VITE_EMAILJS_SERVICE_ID;
const TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
const PUBLIC_KEY  = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

const CONTACT_EMAIL        = import.meta.env.VITE_CONTACT_EMAIL || '';
const CONTACT_GITHUB_URL   = import.meta.env.VITE_CONTACT_GITHUB_URL || '';
const CONTACT_GITHUB_USER  =
  import.meta.env.VITE_CONTACT_GITHUB_USERNAME ||
  (CONTACT_GITHUB_URL
    ? CONTACT_GITHUB_URL.replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/+$/, '')
    : '');
const CONTACT_LINKEDIN_URL = import.meta.env.VITE_CONTACT_LINKEDIN_URL || '';
const CONTACT_PROJECT_URL  = import.meta.env.VITE_CONTACT_PROJECT_URL || '';

const CONTACT_LINKS = [
  ...(CONTACT_EMAIL
    ? [{ icon: LuMail, label: 'Email', value: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` }]
    : []),
  ...(CONTACT_GITHUB_URL
    ? [{ icon: FaGithub, label: 'GitHub', value: CONTACT_GITHUB_USER || 'GitHub', href: CONTACT_GITHUB_URL }]
    : []),
  ...(CONTACT_LINKEDIN_URL
    ? [{ icon: FaLinkedinIn, label: 'LinkedIn', value: 'Connect with me', href: CONTACT_LINKEDIN_URL }]
    : []),
  ...(CONTACT_PROJECT_URL
    ? [{ icon: LuGlobe, label: 'Project', value: 'ASAP AI Interviewer', href: CONTACT_PROJECT_URL }]
    : []),
];

const ContactUs = () => {
  const formRef = useRef(null);
  const navigate = useNavigate();

  const [form, setForm]       = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus]   = useState('idle'); // idle | sending | success | error
  const [errorMsg, setErrorMsg] = useState('');

  const handleChange = (e) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const { name, email, message } = form;

    if (!name.trim() || !email.trim() || !message.trim()) {
      setErrorMsg('Please fill in all required fields.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (!SERVICE_ID || !TEMPLATE_ID || !PUBLIC_KEY || SERVICE_ID.startsWith('your_')) {
      setErrorMsg('EmailJS is not configured yet. Please set VITE_EMAILJS_* variables in frontend/interview-prep-ai/.env.');
      return;
    }

    setErrorMsg('');
    setStatus('sending');

    try {
      await emailjs.sendForm(SERVICE_ID, TEMPLATE_ID, formRef.current, PUBLIC_KEY);
      setStatus('success');
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      console.error('EmailJS error:', err);
      setStatus('error');
      setErrorMsg('Something went wrong. Please try again or email directly.');
    }
  };

  return (
    <div className='w-full min-h-screen bg-[#F5F4F0] text-[#1C1C1C]'>

      {/* ── Navbar ── */}
      <nav className='h-16 bg-[#F5F4F0]/95 backdrop-blur-sm border-b border-[#D8D6D0] sticky top-0 z-30'>
        <div className='max-w-6xl mx-auto px-5 sm:px-8 h-full flex items-center justify-between'>
          <button
            type='button'
            onClick={() => navigate('/')}
            className='flex items-center gap-2.5 group cursor-pointer'
          >
            <span className='w-9 h-9 rounded-xl neu-raised border border-[#D8D6D0] flex items-center justify-center'>
              <img src={LOGO} alt='ASAP AI Interviewer' className='w-5 h-5' />
            </span>
            <span className='text-lg font-bold text-[#1C1C1C] tracking-tight font-editorial'>
              ASAP <span className='text-[#5E5C58] font-medium'>AI Interviewer</span>
            </span>
          </button>

          <button
            type='button'
            onClick={() => navigate(-1)}
            className='flex items-center gap-1.5 text-xs text-[#363636] hover:text-[#1C1C1C] font-semibold transition-colors cursor-pointer px-3 py-1.5 rounded-xl border border-[#D8D6D0] neu-raised'
          >
            <LuArrowLeft aria-hidden='true' />
            Back
          </button>
        </div>
      </nav>

      <div className='max-w-5xl mx-auto px-5 sm:px-8 py-14'>

        {/* ── Page header ── */}
        <div className='text-center mb-12 space-y-3'>
          <p className='text-xs text-[#5E5C58] font-semibold tracking-widest uppercase'>
            Get in Touch
          </p>
          <h1 className='text-3xl sm:text-4xl font-bold text-[#1C1C1C] tracking-tight leading-tight'>
            Let&apos;s Work Together
          </h1>
          <p className='text-[#5E5C58] text-sm sm:text-base max-w-md mx-auto leading-relaxed'>
            Have a question, feedback, or collaboration idea? Drop a message below.
          </p>
        </div>

        {/* ── Two-column layout ── */}
        <div className='grid grid-cols-1 lg:grid-cols-5 gap-7'>

          {/* ── LEFT: contact info ── */}
          <div className='lg:col-span-2 flex flex-col gap-4'>

            {/* Info card */}
            <div className='bg-[#1C1C1C] rounded-2xl p-6 text-[#FDFCF9] border border-[#363636]'>
              <div className='flex items-center gap-2.5 mb-3'>
                <div className='w-9 h-9 rounded-xl bg-[#363636] flex items-center justify-center'>
                  <LuBrainCircuit className='text-[#FDFCF9] text-base' aria-hidden='true' />
                </div>
                <span className='text-sm font-bold tracking-tight font-editorial'>ASAP AI Interviewer</span>
              </div>
              <p className='text-[#C8BEB0] text-xs leading-relaxed'>
                Crafted for candidates preparing deliberately across domain Q&amp;A, resume-grounded interviews, and timed assessments.
              </p>
            </div>

            {/* Links */}
            <div className='flex flex-col gap-3'>
              {CONTACT_LINKS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='flex items-center gap-3 p-4 neu-elevated border border-[#D8D6D0] rounded-2xl hover:border-[#C8BEB0] transition-all'
                >
                  <div className='w-9 h-9 rounded-xl bg-[#111111] flex items-center justify-center shrink-0'>
                    <item.icon className='text-[#FDFCF9] text-sm' aria-hidden='true' />
                  </div>
                  <div className='min-w-0'>
                    <p className='text-[10px] text-[#5E5C58] font-semibold uppercase tracking-widest'>{item.label}</p>
                    <p className='text-xs font-semibold text-[#1C1C1C] truncate'>{item.value}</p>
                  </div>
                </a>
              ))}
            </div>
          </div>

          {/* ── RIGHT: form ── */}
          <div className='lg:col-span-3'>
            <div className='neu-elevated border border-[#D8D6D0] rounded-2xl overflow-hidden'>

              {/* Form header */}
              <div className='bg-[#F5F4F0] border-b border-[#D8D6D0] px-6 sm:px-7 py-5'>
                <h2 className='text-base font-bold text-[#1C1C1C] font-editorial'>Send a Message</h2>
                <p className='text-xs text-[#5E5C58] mt-0.5'>
                  I typically respond within 24 hours.
                </p>
              </div>

              {/* Success state */}
              {status === 'success' ? (
                <div className='flex flex-col items-center justify-center py-20 px-7 text-center'>
                  <div className='w-16 h-16 rounded-2xl bg-green-50 border border-green-100 flex items-center justify-center mb-5 animate-float'>
                    <LuCircleCheck className='text-green-500 text-2xl' />
                  </div>
                  <h3 className='text-lg font-bold text-black mb-2'>Message Sent! 🎉</h3>
                  <p className='text-sm text-gray-400 max-w-xs leading-relaxed mb-7'>
                    Thanks for reaching out. I'll get back to you as soon as possible.
                  </p>
                  <button
                    onClick={() => setStatus('idle')}
                    className='flex items-center gap-2 bg-black text-white text-sm font-semibold px-6 py-2.5 rounded-full hover:bg-gray-800 transition-all duration-200 cursor-pointer hover:-translate-y-0.5 hover:shadow-lg'
                  >
                    Send Another
                  </button>
                </div>
              ) : (
                <form ref={formRef} onSubmit={handleSubmit} className='px-7 py-6 flex flex-col gap-4'>
                  <input type='hidden' name='to_email' value={CONTACT_EMAIL} />
                  <input type='hidden' name='reply_to' value={form.email} />

                  {/* Name + Email row */}
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
                    <div className='flex flex-col gap-1.5'>
                      <label htmlFor='contact-name' className='text-xs font-semibold text-[#363636]'>
                        Your Name <span className='text-[#1C1C1C]'>*</span>
                      </label>
                      <div className='input-box !mb-0 !mt-0'>
                        <LuUser className='text-[#5E5C58] shrink-0 text-sm' aria-hidden='true' />
                        <input
                          id='contact-name'
                          name='name'
                          value={form.name}
                          onChange={handleChange}
                          placeholder='John Doe'
                          className='flex-1 bg-transparent outline-none text-sm text-[#1C1C1C] placeholder:text-[#5E5C58]'
                        />
                      </div>
                    </div>

                    <div className='flex flex-col gap-1.5'>
                      <label htmlFor='contact-email' className='text-xs font-semibold text-[#363636]'>
                        Email Address <span className='text-[#1C1C1C]'>*</span>
                      </label>
                      <div className='input-box !mb-0 !mt-0'>
                        <LuMail className='text-[#5E5C58] shrink-0 text-sm' aria-hidden='true' />
                        <input
                          id='contact-email'
                          name='email'
                          type='email'
                          value={form.email}
                          onChange={handleChange}
                          placeholder='john@example.com'
                          className='flex-1 bg-transparent outline-none text-sm text-[#1C1C1C] placeholder:text-[#5E5C58]'
                        />
                      </div>
                    </div>
                  </div>

                  {/* Subject */}
                  <div className='flex flex-col gap-1.5'>
                    <label htmlFor='contact-subject' className='text-xs font-semibold text-[#363636]'>
                      Subject
                    </label>
                    <div className='input-box !mb-0 !mt-0'>
                      <LuMessageSquare className='text-[#5E5C58] shrink-0 text-sm' aria-hidden='true' />
                      <input
                        id='contact-subject'
                        name='subject'
                        value={form.subject}
                        onChange={handleChange}
                        placeholder='Collaboration, Feedback, Question…'
                        className='flex-1 bg-transparent outline-none text-sm text-[#1C1C1C] placeholder:text-[#5E5C58]'
                      />
                    </div>
                  </div>

                  {/* Message */}
                  <div className='flex flex-col gap-1.5'>
                    <label htmlFor='contact-message' className='text-xs font-semibold text-[#363636]'>
                      Message <span className='text-[#1C1C1C]'>*</span>
                    </label>
                    <textarea
                      id='contact-message'
                      name='message'
                      value={form.message}
                      onChange={handleChange}
                      rows={5}
                      placeholder='How can we help?'
                      className='w-full text-sm text-[#1C1C1C] neu-inset rounded-xl px-4 py-3 border border-[#D8D6D0] outline-none focus:border-[#1C1C1C] focus:bg-[#FDFCF9] transition-all resize-none placeholder:text-[#5E5C58] custom-scrollbar'
                    />
                  </div>

                  {/* Error */}
                  {errorMsg && (
                    <p role='alert' className='text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs font-medium'>
                      {errorMsg}
                    </p>
                  )}

                  {/* Submit */}
                  <button
                    type='submit'
                    disabled={status === 'sending'}
                    className='btn-primary mt-1 disabled:opacity-60 disabled:cursor-not-allowed'
                  >
                    {status === 'sending' ? (
                      <>
                        <LuLoaderCircle className='text-base animate-spin' aria-hidden='true' />
                        Sending…
                      </>
                    ) : (
                      <>
                        <LuSend className='text-base' aria-hidden='true' />
                        Send Message
                      </>
                    )}
                  </button>

                  <p className='text-[11px] text-[#5E5C58] text-center'>
                    Your message is sent directly via EmailJS.
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <div className='text-xs bg-[#F5F4F0] text-center p-6 border-t border-[#D8D6D0] mt-10'>
        <span className='text-[#5E5C58]'>ASAP AI Interviewer · Practice Smarter</span>
      </div>
    </div>
  );
};

export default ContactUs;
