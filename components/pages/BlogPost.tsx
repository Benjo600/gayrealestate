import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    ArrowLeft, 
    Calendar, 
    Clock, 
    User, 
    ArrowRight, 
    Star, 
    Send, 
    CheckCircle2, 
    Share2, 
    Twitter, 
    Facebook, 
    Linkedin as LinkedInIcon,
    ChevronRight,
    Bookmark
} from 'lucide-react';


import { BLOG_POSTS } from '../../data/blogs';
import Footer from '../Footer';
import SEOHead from '../SEOHead';
import NotFound from './NotFound';
import { agents } from '../../data/agents';
import type { CountryCode } from 'libphonenumber-js';
import { sendGenericTelegram } from '../../services/telegramService';
import { checkLead, honeypotStyle, toE164, waitMinSubmitTime } from '../../lib/spamGuard';
import { DEFAULT_PHONE_COUNTRY } from '../../lib/phoneCountries';
import { PhoneInput } from '../ui/PhoneInput';

const BASE_URL = 'https://www.gayrealestatect.net';

const AUTHOR_AGENT_MAP: Record<string, string> = {
    'Arek Wtulich': 'arek',
    'Abby Dudarewicz': 'abby',
    'Travis Lipinski': 'travis',
    'Jake Earl': 'jake',
    'Carolyn Futtner': 'carolyn',
};

/** Agent practice/career start year for author bylines (not a shared brand claim). */
const AUTHOR_START_YEAR: Record<string, number> = {
    arek: 2020,
    abby: 2022,
    travis: 2021,
    jake: 2010,
    carolyn: 2005,
};

/** Format ISO date (2026-02-22) to display format (February 22, 2026) */
const formatDate = (isoDate: string): string => {
    const [year, month, day] = isoDate.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }).toUpperCase();
};

/** Truncate meta description to ~160 chars (matches edge seo-injector) */
const truncateMeta = (s: string, max = 160): string =>
    s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;

// ─── Inline Blog CTA Form ────────────────────────────────────────────────────
type FormStatus = 'idle' | 'submitting' | 'success' | 'error';

interface BlogCTAFormProps {
    postTitle: string;
    authorName: string;
    agentId?: string;
}

const BlogCTAForm: React.FC<BlogCTAFormProps> = ({ postTitle, authorName, agentId }) => {
    const [status, setStatus] = useState<FormStatus>('idle');
    const [errorMsg, setErrorMsg] = useState('');
    const [form, setForm] = useState({
        name: '',
        email: '',
        phone: '',
        phoneCountry: DEFAULT_PHONE_COUNTRY as CountryCode,
        message: '',
        company: '',
    });
    const openedAt = useRef(Date.now());

    const change = (key: keyof typeof form) =>
        (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            setForm(prev => ({ ...prev, [key]: e.target.value }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('submitting');

        const e164 = toE164(form.phone, form.phoneCountry);
        const meta = {
            name: form.name,
            email: form.email,
            phone: e164,
            phoneCountry: form.phoneCountry,
            message: form.message,
            requireEmail: true,
            _hp: form.company,
            _ts: openedAt.current,
        };

        const check = checkLead(meta, { requireEmail: true, skipTiming: true });
        if (check.pass === false) {
            if (check.drop) {
                setStatus('success');
                return;
            }
            setErrorMsg(check.reason);
            setStatus('error');
            setTimeout(() => { setStatus('idle'); setErrorMsg(''); }, 5000);
            return;
        }

        try {
            const now = new Date().toLocaleString('en-US', {
                timeZone: 'America/New_York',
                dateStyle: 'medium',
                timeStyle: 'short',
            });

            const text = [
                `📰 <b>Blog Enquiry — "${postTitle}"</b>`,
                `<i>Submitted by a reader${authorName ? ` of ${authorName}'s article` : ' of this article'}</i>`,
                '',
                `👤 <b>Name:</b> ${form.name}`,
                `📧 <b>Email:</b> ${form.email}`,
                `📞 <b>Phone:</b> ${e164}`,
                `💬 <b>Message:</b> ${form.message || 'None'}`,
                '',
                `🕐 <i>Received: ${now} ET</i>`,
            ].join('\n');

            await waitMinSubmitTime(openedAt.current);
            await sendGenericTelegram(text, agentId, meta);
            setStatus('success');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
            setStatus('error');
            setTimeout(() => { setStatus('idle'); setErrorMsg(''); }, 5000);
        }
    };

    const inputCls = 'w-full px-4 py-3 bg-slate-50/50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/20 focus:border-brand-400 transition-all text-sm';

    if (status === 'success') {
        return (
            <div className="text-center py-8 animate-in fade-in zoom-in-95 duration-500">
                <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-green-200">
                    <CheckCircle2 className="w-8 h-8 text-green-500" />
                </div>
                <h3 className="text-xl font-display font-bold text-slate-900 mb-2">Expert Consultation Booked</h3>
                <p className="text-slate-600 text-sm max-w-xs mx-auto">
                    A specialist will be in touch shortly to assist with your journey.
                </p>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-4 relative">
            <div style={honeypotStyle} aria-hidden="true">
                <label htmlFor="blog-cta-company">Company</label>
                <input id="blog-cta-company" name="company" type="text" tabIndex={-1} autoComplete="off" value={form.company} onChange={change('company')} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                   <input required value={form.name} onChange={change('name')} placeholder="Full Name *" autoComplete="name" className={inputCls} />
                </div>
                <div>
                   <input required type="email" value={form.email} onChange={change('email')} placeholder="Email Address *" autoComplete="email" className={inputCls} />
                </div>
            </div>
            <div className="relative z-20">
                <PhoneInput
                    id="blog-phone"
                    variant="blog"
                    required
                    country={form.phoneCountry}
                    national={form.phone}
                    onCountryChange={(code) => setForm((p) => ({ ...p, phoneCountry: code }))}
                    onNationalChange={(value) => setForm((p) => ({ ...p, phone: value }))}
                />
            </div>
            <button
                type="submit"
                disabled={status === 'submitting'}
                className="w-full px-6 py-3 bg-slate-900 text-white font-bold rounded-xl shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-70 text-sm"
            >
                {status === 'submitting' ? 'Booking...' : 'Get Free Consultation'}
            </button>
            {status === 'error' && <p className="text-xs text-red-600">{errorMsg}</p>}
        </form>
    );
};

// ────────────────────────────────────────────────────────────────────────────

const BlogPost: React.FC = () => {
    const { slug } = useParams<{ slug: string }>();
    const post = BLOG_POSTS.find(p => p.slug === slug);
    const contentRef = useRef<HTMLDivElement>(null);
    const [scrollProgress, setScrollProgress] = useState(0);
    const [headings, setHeadings] = useState<{ id: string; text: string }[]>([]);
    const [activeId, setActiveId] = useState<string>('');

    // Extract headings for Table of Contents
    useEffect(() => {
        if (post && contentRef.current) {
            const hElements = contentRef.current.querySelectorAll('h2');
            const hData = Array.from(hElements).map((h, i) => {
                const id = `heading-${i}`;
                (h as HTMLElement).id = id;
                return { id, text: (h as HTMLElement).innerText };
            });
            setHeadings(hData);
        }
    }, [post]);

    // Handle scroll progress and active section
    useEffect(() => {
        const handleScroll = () => {
            const totalScroll = document.documentElement.scrollTop;
            const windowHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
            setScrollProgress((totalScroll / windowHeight) * 100);

            // Find active heading (using standard find with reversed array for compatibility)
            const hElements = Array.from(document.querySelectorAll('h2'));
            const currentHeading = [...hElements].reverse().find(h => h.getBoundingClientRect().top < 150);
            if (currentHeading) setActiveId(currentHeading.id);
        };

        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    useEffect(() => {
        if (post) window.scrollTo(0, 0);
    }, [post]);

    const agentId = post ? AUTHOR_AGENT_MAP[post.author] : undefined;
    const agent = agentId ? agents[agentId] : undefined;

    const blogSEOData = useMemo(() => {
        if (!post) return null;
        const canonicalUrl = `${BASE_URL}/blog/${post.slug}`;
        const absoluteImage = post.image.startsWith('http') ? post.image : `${BASE_URL}${post.image}`;
        const description = truncateMeta(post.excerpt);
        return {
            title: `${post.title} | Gay Real Estate CT`,
            description,
            canonical: canonicalUrl,
            structuredData: [
                {
                    '@context': 'https://schema.org',
                    '@type': 'BlogPosting',
                    '@id': canonicalUrl,
                    mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
                    headline: post.title,
                    description,
                    url: canonicalUrl,
                    inLanguage: 'en-US',
                    image: { '@type': 'ImageObject', url: absoluteImage },
                    datePublished: post.date,
                    dateModified: post.date,
                    articleSection: post.category,
                    ...(post.author ? { author: {
                        '@type': 'Person',
                        name: post.author,
                        jobTitle: post.authorRole,
                        ...(agentId ? { url: `${BASE_URL}/agent/${agentId}` } : {}),
                    } } : {}),
                    publisher: {
                        '@type': 'Organization',
                        name: 'GayRealEstateCT.net',
                        url: BASE_URL,
                        logo: { '@type': 'ImageObject', url: `${BASE_URL}/logo.png` },
                    },
                },
                {
                    '@context': 'https://schema.org',
                    '@type': 'BreadcrumbList',
                    itemListElement: [
                        { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
                        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE_URL}/blog` },
                        { '@type': 'ListItem', position: 3, name: post.title, item: canonicalUrl },
                    ],
                },
                ...(post.faq?.length ? [{
                    '@context': 'https://schema.org',
                    '@type': 'FAQPage',
                    mainEntity: post.faq.map(({ question, answer }) => ({
                        '@type': 'Question',
                        name: question,
                        acceptedAnswer: { '@type': 'Answer', text: answer },
                    })),
                }] : []),
            ]
        };
    }, [post, agentId]);

    if (!post) return <NotFound />;

    return (
        <div className="min-h-screen bg-white selection:bg-brand-100 selection:text-brand-900 font-sans">
            {blogSEOData && (
                <SEOHead
                    {...blogSEOData}
                    ogType="article"
                    ogImage={post.image.startsWith('http') ? post.image : `${BASE_URL}${post.image}`}
                    ogImageAlt={post.imageAlt ?? post.title}
                    keywords={post.seoKeywords}
                    author={post.author || undefined}
                    twitterCreator="@GayRealEstateCT"
                />
            )}

            {/* Sticky Progress Bar */}
            <div className="fixed top-0 left-0 right-0 h-1.5 z-[100] bg-slate-100/50 backdrop-blur-sm origin-left">
                <div 
                    className="h-full bg-gradient-to-r from-red-500 via-orange-500 via-yellow-500 via-green-500 via-blue-500 to-purple-500 transition-all duration-150"
                    style={{ width: `${scrollProgress}%` }}
                />
            </div>

            {/* Premium Floating Back Button */}
            <div className="fixed top-8 left-8 z-[60] hidden md:block">
                <Link 
                    to="/" 
                    className="group flex items-center gap-3 px-5 py-3 bg-white/80 backdrop-blur-xl border border-slate-200/50 rounded-2xl shadow-xl hover:shadow-2xl hover:-translate-y-0.5 transition-all duration-300"
                >
                    <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center transition-transform group-hover:-translate-x-1">
                        <ArrowLeft className="w-4 h-4" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 leading-none mb-1">Return</span>
                        <span className="text-sm font-bold text-slate-900 leading-none">Home</span>
                    </div>
                </Link>
            </div>

            {/* Post Header / Hero */}
            <header className="relative w-full pt-20 pb-16 md:pt-32 md:pb-24 overflow-hidden bg-slate-50">
                {/* Decorative Elements */}
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(124,58,237,0.08),transparent_50%)]" />
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(244,63,94,0.05),transparent_50%)]" />
                
                <div className="max-w-7xl mx-auto px-6 md:px-12 relative z-10">
                    <div className="max-w-4xl">
                        <nav aria-label="Breadcrumb" className="mb-6 md:mb-8">
                            <ol className="flex flex-wrap items-center gap-1.5 text-[10px] md:text-xs font-bold uppercase tracking-[0.2em] text-slate-400">
                                <li>
                                    <Link to="/" className="hover:text-brand-600 transition-colors">
                                        Home
                                    </Link>
                                </li>
                                <li aria-hidden="true" className="text-slate-300">
                                    <ChevronRight className="w-3 h-3" />
                                </li>
                                <li>
                                    <Link to="/blog" className="hover:text-brand-600 transition-colors">
                                        Blog
                                    </Link>
                                </li>
                                <li aria-hidden="true" className="text-slate-300">
                                    <ChevronRight className="w-3 h-3" />
                                </li>
                                <li className="min-w-0">
                                    <span className="text-slate-600 block max-w-[12rem] sm:max-w-md md:max-w-xl truncate" aria-current="page">
                                        {post.title}
                                    </span>
                                </li>
                            </ol>
                        </nav>

                        <motion.div 
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6 }}
                            className="flex items-center gap-4 mb-8 md:mb-12"
                        >
                            <span className="px-4 py-1.5 bg-white border border-slate-200 text-brand-600 text-[10px] md:text-xs font-bold uppercase tracking-[0.3em] rounded-full shadow-sm">
                                {post.category}
                            </span>
                            <div className="w-1 h-1 rounded-full bg-slate-300" />
                            <span className="text-slate-500 text-[10px] md:text-xs font-bold uppercase tracking-widest flex items-center gap-2">
                                <Clock className="w-3.5 h-3.5 text-brand-500" />
                                {post.readTime}
                            </span>
                        </motion.div>

                        <motion.h1 
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, delay: 0.1 }}
                            className="text-4xl md:text-6xl lg:text-7xl font-display font-bold text-slate-900 mb-10 md:mb-16 leading-[1.05] tracking-tight"
                        >
                            {post.title}
                        </motion.h1>

                        <motion.div 
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, delay: 0.2 }}
                            className="flex flex-wrap items-center gap-8 md:gap-12"
                        >
                            {post.author && (agent ? (
                                <Link to={`/agent/${agent.id}`} className="flex items-center gap-4 group">
                                    <div className="relative p-1 rounded-2xl bg-white border border-slate-200 group-hover:border-brand-400 transition-colors shadow-sm">
                                        <img src={agent.image} alt={agent.name} className="w-16 h-16 md:w-20 md:h-20 rounded-xl object-cover grayscale-[0.05] group-hover:grayscale-0 transition-all" style={{ objectPosition: 'center 20%' }} />
                                    </div>
                                    <div>
                                        <p className="text-slate-900 font-bold text-lg mb-0.5 group-hover:text-brand-600 transition-colors">{post.author}</p>
                                        <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest">{post.authorRole}</p>
                                    </div>
                                </Link>
                            ) : (
                                <div className="flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-full bg-slate-200 flex items-center justify-center">
                                        <User className="w-6 h-6 text-slate-400" />
                                    </div>
                                    <p className="text-slate-900 font-bold text-lg">{post.author}</p>
                                </div>
                            ))}

                            {post.author && <div className="hidden sm:block h-12 w-px bg-slate-200" />}
                            
                            <div className="flex flex-col">
                                <span className="text-slate-400 text-[10px] font-black uppercase tracking-widest mb-1.5">Published</span>
                                <span className="text-slate-900 font-bold text-lg">{formatDate(post.date)}</span>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </header>

            {/* Featured Image Section */}
            <div className="max-w-7xl mx-auto px-6 md:px-12 -mt-10 md:-mt-16">
                <motion.div 
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.8, delay: 0.3 }}
                    className="relative w-full aspect-[4/3] sm:aspect-[16/9] lg:aspect-[21/9] min-h-[260px] sm:min-h-0 rounded-3xl sm:rounded-[2.5rem] overflow-hidden shadow-xl sm:shadow-2xl shadow-slate-200 border-4 sm:border-8 border-white"
                >
                    <img 
                        src={post.image} 
                        alt={post.imageAlt ?? post.title}
                        className="w-full h-full object-cover" 
                        style={{ objectPosition: 'center 28%' }}
                        fetchPriority="high" 
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
                    {post.image.startsWith('/images/blog-heroes/december-2026/') && (
                        <span className="absolute bottom-3 right-3 rounded bg-slate-950/75 px-2 py-1 text-xs text-white">Illustrative image</span>
                    )}
                </motion.div>
            </div>

            {/* Layout Body */}
            <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-16 md:gap-24 px-6 md:px-12 py-20 md:py-32">
                
                {/* Article Content */}
                <article className="relative">
                    <p className="text-xl md:text-2xl text-slate-900 font-serif italic leading-relaxed mb-16 md:mb-24 relative">
                        <span className="absolute -left-10 top-0 text-7xl text-brand-100 font-serif leading-none opacity-50">"</span>
                        {post.excerpt}
                    </p>

                    <div 
                        ref={contentRef}
                        className="blog-content prose prose-lg prose-slate max-w-none font-prose
                        prose-headings:font-display prose-headings:font-bold prose-headings:text-slate-900
                        prose-h2:text-3xl md:prose-h2:text-4xl prose-h2:mt-24 prose-h2:mb-10 prose-h2:tracking-tight
                        prose-p:text-slate-600 prose-p:leading-relaxed prose-p:mb-10 prose-p:text-base md:prose-p:text-lg prose-p:font-normal
                        prose-strong:text-slate-900 prose-strong:font-bold
                        prose-a:text-brand-600 prose-a:no-underline prose-a:font-bold hover:prose-a:text-brand-800 transition-colors border-b border-brand-200/50
                        prose-ul:list-none prose-ul:pl-0 prose-li:pl-0 prose-li:mb-6
                        prose-li:before:content-[''] prose-li:before:inline-block prose-li:before:w-2.5 prose-li:before:h-2.5 
                        prose-li:before:bg-brand-500 prose-li:before:rounded-full prose-li:before:mr-5 prose-li:before:mb-0.5"
                        dangerouslySetInnerHTML={{ __html: post.content }}
                    />

                    {post.faq && post.faq.length > 0 && (
                        <section
                            aria-labelledby="faq-heading"
                            className="mt-24 md:mt-32 pt-16 border-t border-slate-100"
                        >
                            <h2
                                id="faq-heading"
                                className="font-display font-bold text-slate-900 text-3xl md:text-4xl tracking-tight mb-10"
                            >
                                Frequently Asked Questions
                            </h2>
                            <div className="space-y-4">
                                {post.faq.map((item, index) => (
                                    <details
                                        key={index}
                                        className="group rounded-2xl border border-slate-100 bg-slate-50/50 open:bg-white open:shadow-sm open:border-slate-200 transition-all"
                                    >
                                        <summary className="cursor-pointer list-none flex items-start justify-between gap-4 px-6 py-5 font-display font-bold text-slate-900 text-lg md:text-xl tracking-tight marker:content-none [&::-webkit-details-marker]:hidden">
                                            <h3 className="text-base md:text-lg font-bold text-slate-900 leading-snug">
                                                {item.question}
                                            </h3>
                                            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0 mt-0.5 transition-transform group-open:rotate-90" />
                                        </summary>
                                        <p className="px-6 pb-6 text-slate-600 text-base md:text-lg leading-relaxed font-normal">
                                            {item.answer}
                                        </p>
                                    </details>
                                ))}
                            </div>
                        </section>
                    )}

                </article>

                {/* Sidebar */}
                <aside className="relative">
                    <div className="sticky top-24 space-y-10">
                        
                        {/* Table of Contents Card */}
                        <div className="bg-white rounded-[2rem] p-8 border border-slate-100 shadow-xl shadow-slate-200/40 relative overflow-hidden">
                             <div className="absolute top-0 right-0 p-6 opacity-5">
                                <Bookmark className="w-16 h-16" />
                             </div>
                             <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-8 flex items-center gap-3">
                                <span className="w-6 h-px bg-slate-200" />
                                On this page
                            </h4>
                            <nav className="space-y-4">
                                {headings.map((h) => (
                                    <a 
                                        key={h.id} 
                                        href={`#${h.id}`}
                                        className={`group flex items-start gap-4 text-sm font-bold leading-snug transition-all duration-300 ${
                                            activeId === h.id 
                                            ? 'text-brand-600' 
                                            : 'text-slate-400 hover:text-slate-900'
                                        }`}
                                    >
                                        <div className={`w-1.5 h-1.5 rounded-full mt-2 transition-all ${
                                            activeId === h.id ? 'bg-brand-500 scale-125' : 'bg-slate-200 group-hover:bg-slate-400'
                                        }`} />
                                        <span>{h.text}</span>
                                    </a>
                                ))}
                            </nav>
                        </div>

                        {/* Author Card - Premium */}
                        {agent && (
                             <div className="bg-slate-900 rounded-[2rem] p-8 text-white relative overflow-hidden group">
                                <div className="absolute inset-0 bg-gradient-to-br from-brand-500/20 to-transparent opacity-50 transition-opacity group-hover:opacity-100" />
                                
                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 mb-8 relative z-10">Expert Author</p>
                                
                                <div className="flex items-center gap-5 mb-8 relative z-10">
                                    <div className="relative group/photo">
                                        <div className="absolute -inset-2 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl opacity-20 group-hover/photo:opacity-40 transition-opacity blur-[2px]" />
                                        <img src={agent.image} alt={agent.name} className="relative w-32 h-32 rounded-xl object-cover border-2 border-white/10 shadow-2xl" style={{ objectPosition: 'center 20%' }} />
                                        <div className="absolute -bottom-2 -right-2 w-8 h-8 bg-brand-500 rounded-full border-4 border-slate-900 flex items-center justify-center shadow-lg">
                                            <CheckCircle2 className="w-5 h-5 text-white" />
                                        </div>
                                    </div>
                                    <div>
                                        <p className="font-display font-bold text-lg">{agent.name}</p>
                                        <p className="text-xs text-brand-400 font-bold uppercase tracking-widest">{post.authorRole}</p>
                                    </div>
                                </div>
                                <p className="text-sm text-white/70 leading-relaxed mb-8 relative z-10 font-light">
                                   Dedicated to helping the LGBTQ+ community find a place to call home
                                   {agentId && AUTHOR_START_YEAR[agentId]
                                       ? ` since ${AUTHOR_START_YEAR[agentId]}.`
                                       : '.'}
                                </p>
                                <Link to={`/agent/${agent.id}`} className="relative z-10 flex items-center justify-between group/btn px-6 py-4 bg-white/10 hover:bg-white text-white hover:text-slate-900 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-300">
                                    Explore Profile
                                    <ChevronRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                                </Link>
                            </div>
                        )}


                    </div>
                </aside>
            </main>

            {/* Next Step Section - Ultra Modern */}
            <section className="bg-white pb-16 md:pb-32 px-4 md:px-6">
                 <div className="max-w-7xl mx-auto">
                    <div className="relative bg-slate-50 rounded-2xl md:rounded-[4rem] p-6 sm:p-8 md:p-24 overflow-hidden border border-slate-200/50">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-brand-300 via-brand-600 to-brand-800" />

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center">
                            <div>
                                <h2 className="text-2xl sm:text-4xl md:text-6xl font-display font-bold text-slate-900 mb-4 md:mb-8 leading-[1.1] tracking-tight">
                                    {post.author
                                        ? <>Reach out to <span className="pride-gradient-text italic">{post.author.split(' ')[0]}</span> Today.</>
                                        : <>Reach out to <span className="pride-gradient-text italic">GayRealEstateCT</span>.</>}
                                </h2>
                                <p className="text-base md:text-lg text-slate-500 font-light leading-relaxed mb-4 max-w-lg">
                                    Have questions about this article? {post.author ? `Connect with ${post.author.split(' ')[0]}` : 'Contact our team'} for LGBTQ+ inclusive real estate guidance in Connecticut.
                                </p>
                            </div>
                            <div className="bg-white/80 backdrop-blur-xl rounded-xl md:rounded-[3rem] p-5 md:p-12 shadow-xl shadow-slate-200 border border-white">
                                <BlogCTAForm postTitle={post.title} authorName={post.author} agentId={post.contactAgentId || agentId} />
                            </div>
                        </div>
                    </div>
                 </div>
            </section>

            {/* Related Discoveries */}
             <section className="py-32 px-6 bg-white border-t border-slate-50">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-20">
                        <div>
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400 mb-4">Related Discoveries</h3>
                            <p className="text-3xl font-display font-bold text-slate-900">Recommended for you</p>
                        </div>
                        <Link to="/blog" className="flex items-center gap-2 text-sm font-bold text-brand-600 hover:text-brand-800 transition-colors">
                            View All Articles <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-16">
                        {(() => {
                            const sameCategory = BLOG_POSTS.filter(p => p.id !== post.id && p.category === post.category);
                            const others = BLOG_POSTS.filter(p => p.id !== post.id && p.category !== post.category);
                            return [...sameCategory, ...others].slice(0, 3);
                        })().map((p) => (
                            <Link key={p.id} to={`/blog/${p.slug}`} className="group block">
                                <div className="relative aspect-[4/3] rounded-[2rem] overflow-hidden mb-8 shadow-lg">
                                    <img src={p.image} alt={p.title} className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110" style={{ objectPosition: 'center 30%' }} loading="lazy" />
                                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                                <div className="space-y-4 px-2">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-brand-600 block">{p.category}</span>
                                    <h4 className="text-2xl font-bold text-slate-900 leading-tight group-hover:text-brand-700 transition-colors">{p.title}</h4>
                                    <div className="flex items-center gap-4 pt-2">
                                        <div className="h-px flex-1 bg-slate-100 group-hover:bg-brand-200 transition-colors" />
                                        <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-brand-600 group-hover:translate-x-1 transition-all" />
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </div>
            </section>

            <Footer />
        </div>
    );
};

export default BlogPost;
