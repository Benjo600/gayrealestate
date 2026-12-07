import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, User } from 'lucide-react';
import SEOHead from '../SEOHead';
import { BLOG_POSTS } from '../../data/blogs';

const BASE_URL = 'https://www.gayrealestatect.net';


// Editorial batch membership, intentionally independent of each article's publish date.
const BATCHES = [
    { id: 'september-2026', label: 'September 2026', slugs: [
        'connecticut-crumbling-foundations-home-buyers',
        'selling-connecticut-house-from-out-of-state',
        'new-britain-ct-home-price-comparison',
        'west-hartford-building-permits-home-buyers',
    ] },
    { id: 'october-2026', label: 'October 2026', slugs: [
        'stamford-train-station-parking-home-buyers',
        'sell-before-buying-next-home-connecticut',
        'sewer-scope-inspection-connecticut',
        'final-walk-through-unfinished-repairs-connecticut',
    ] },
    { id: 'november-2026', label: 'November 2026', slugs: [
        'selling-inherited-house-connecticut-checklist',
        'buying-vacant-land-connecticut-buildable-lot',
        'buying-home-local-historic-district-connecticut',
        'buying-tenant-occupied-multifamily-connecticut',
    ] },
    { id: 'december-2026', label: 'December 2026', slugs: [
        'west-hartford-home-sale-net-proceeds',
        'buying-house-flood-zone-connecticut',
        'oil-heat-running-cost-connecticut-home-buyers',
        'west-hartford-vs-farmington-525k-home-budget',
    ] },
] as const;

type Post = (typeof BLOG_POSTS)[number];
const postsBySlug = new Map(BLOG_POSTS.map(post => [post.slug, post]));
const batchGroups = BATCHES.map(batch => ({
    ...batch,
    posts: batch.slugs.map(slug => postsBySlug.get(slug)).filter((post): post is Post => post !== undefined),
})).filter(batch => batch.posts.length > 0);
const batchedPosts = batchGroups.flatMap(batch => batch.posts);
const batchSlugs = new Set(batchedPosts.map(post => post.slug));
const batchReleaseDate = batchedPosts.map(post => post.date).sort((a, b) => b.localeCompare(a))[0];
const ungroupedPosts = BLOG_POSTS.filter(post => !batchSlugs.has(post.slug))
    .sort((a, b) => b.date.localeCompare(a.date));
const newerPosts = ungroupedPosts.filter(post => batchReleaseDate && post.date > batchReleaseDate);
const archivePosts = ungroupedPosts.filter(post => !batchReleaseDate || post.date <= batchReleaseDate);
const orderedPosts = [...newerPosts, ...batchedPosts, ...archivePosts];

const formatPublishDate = (date: string) => new Date(date).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

const ArticleGrid = ({ posts, showPublishDate = true }: { posts: Post[]; showPublishDate?: boolean }) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {posts.map(post => (
            <Link
                key={post.slug}
                to={`/blog/${post.slug}`}
                className="group bg-white rounded-2xl shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden border border-slate-100 flex flex-col h-full"
            >
                <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">
                    <img
                        src={post.image}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        style={{ objectPosition: 'center 30%' }}
                        loading="lazy"
                    />
                    <div className="absolute top-4 left-4 bg-purple-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide">
                        {post.category}
                    </div>
                </div>

                <div className="p-6 flex flex-col flex-grow">
                    <h3 className="text-xl font-bold text-slate-900 mb-3 group-hover:text-purple-600 transition-colors">
                        {post.title}
                    </h3>

                    <p className="text-slate-600 mb-6 line-clamp-3 flex-grow">
                        {post.excerpt}
                    </p>

                    <div className="mt-auto pt-6 border-t border-slate-100">
                        <div className="flex flex-wrap items-center text-sm text-slate-500 gap-y-2">
                            <div className="flex items-center w-full mb-2">
                                <User className="w-4 h-4 mr-2 text-purple-500 flex-shrink-0" />
                                <span className="truncate">{post.author}</span>
                            </div>
                            {showPublishDate && (
                                <div className="flex items-center mr-4">
                                    <Calendar className="w-4 h-4 mr-2 text-purple-500" />
                                    <time dateTime={post.date}>{formatPublishDate(post.date)}</time>
                                </div>
                            )}
                            <div className="flex items-center">
                                <Clock className="w-4 h-4 mr-2 text-purple-500" />
                                {post.readTime}
                            </div>
                        </div>
                    </div>
                </div>
            </Link>
        ))}
    </div>
);

const blogIndexStructuredData = [
    {
        '@context': 'https://schema.org',
        '@type': 'Blog',
        name: 'LGBTQ+ Real Estate Blog | GayRealEstateCT.net',
        description: 'Expert guides, neighborhood spotlights, and market insights for LGBTQ+ home buyers and sellers in Connecticut.',
        url: `${BASE_URL}/blog`,
        publisher: { '@type': 'Organization', name: 'GayRealEstateCT.net', url: BASE_URL },
    },
    {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'LGBTQ+ Real Estate Blog — All Articles',
        url: `${BASE_URL}/blog`,
        numberOfItems: orderedPosts.length,
        itemListElement: orderedPosts.map((post, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            url: `${BASE_URL}/blog/${post.slug}`,
            name: post.title,
        })),
    },
    {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE_URL}/blog` },
        ],
    },
];

const BlogIndex: React.FC = () => {
    return (
        <div className="min-h-screen bg-slate-50 font-sans selection:bg-purple-100 selection:text-purple-900">
            <SEOHead
                title="LGBTQ+ Real Estate Blog | GayRealEstateCT.net"
                description="Expert guides, neighborhood spotlights, and market insights for LGBTQ+ home buyers and sellers in Connecticut. Browse our full library of in-depth articles."
                canonical="https://www.gayrealestatect.net/blog"
                keywords="LGBTQ real estate blog Connecticut, gay home buying guide CT, LGBTQ neighborhood guide Connecticut"
                ogImage="/hero-house.png"
                ogImageAlt="LGBTQ+ Real Estate Blog — Connecticut home insights"
                structuredData={blogIndexStructuredData}
            />

            <nav className="absolute top-0 left-0 right-0 p-4 z-10">
                <Link
                    to="/"
                    className="inline-flex items-center text-slate-600 hover:text-purple-600 transition-colors bg-white/80 backdrop-blur-sm px-4 py-2 rounded-full text-sm font-medium shadow-sm hover:shadow"
                >
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Back to Home
                </Link>
            </nav>

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16">
                <div className="text-center mb-16">
                    <h1 className="text-4xl md:text-5xl font-bold text-slate-900 mb-4 tracking-tight">
                        Connecticut Real Estate Insights
                    </h1>
                    <p className="text-lg md:text-xl text-slate-600 max-w-2xl mx-auto">
                        Expert advice, neighborhood guides, and market updates for LGBTQ+ buyers and sellers in Connecticut.
                    </p>
                </div>

                {newerPosts.length > 0 && (
                    <section aria-labelledby="latest-articles" className="mb-16">
                        <h2 id="latest-articles" className="text-3xl font-bold text-slate-900 mb-6">Latest articles</h2>
                        <ArticleGrid posts={newerPosts} />
                    </section>
                )}

                {batchGroups.length > 0 && (
                    <div className="mb-16">
                        <div className="rounded-2xl border border-purple-100 bg-white px-5 py-5 sm:px-7 mb-10">
                            <p className="text-slate-700 font-semibold">September–December 2026 collection</p>
                            {batchReleaseDate && (
                                <p className="text-sm text-slate-600 mt-1">
                                    Published <time dateTime={batchReleaseDate}>{formatPublishDate(batchReleaseDate)}</time>
                                </p>
                            )}
                            <nav aria-label="Jump to a blog batch" className="flex flex-wrap gap-2 mt-4">
                                {batchGroups.map(batch => (
                                    <a key={batch.id} href={`#${batch.id}`} className="rounded-full bg-purple-50 px-4 py-2 text-sm font-medium text-purple-800 hover:bg-purple-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600">
                                        {batch.label}
                                    </a>
                                ))}
                            </nav>
                        </div>
                        {batchGroups.map(batch => (
                            <section key={batch.id} id={batch.id} aria-labelledby={`${batch.id}-heading`} className="scroll-mt-8 mb-12">
                                <h2 id={`${batch.id}-heading`} className="text-2xl sm:text-3xl font-bold text-slate-900 mb-5">{batch.label} batch</h2>
                                <ArticleGrid posts={batch.posts} showPublishDate={false} />
                            </section>
                        ))}
                    </div>
                )}

                {archivePosts.length > 0 && (
                    <section aria-labelledby="earlier-articles">
                        <h2 id="earlier-articles" className="text-3xl font-bold text-slate-900 mb-6">Earlier articles</h2>
                        <ArticleGrid posts={archivePosts} />
                    </section>
                )}
            </main>
        </div>
    );
};

export default BlogIndex;
