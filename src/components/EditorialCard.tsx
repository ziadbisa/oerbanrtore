import { memo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  Clock,
  Eye,
  Flame,
  FlaskConical,
  Newspaper,
  Play,
  Sparkles,
  Video,
} from 'lucide-react';
import { CONTENT_TOPIC_META, CONTENT_TYPE_META } from '../data/editorialContent';
import { formatRelativeEditorialTime } from '../services/contentApi';
import type { ContentType, EditorialContent } from '../types';
import { ResilientImage } from './ResilientImage';

interface EditorialCardProps {
  item: EditorialContent;
  variant?: 'standard' | 'featured';
}

export function getContentTypeIcon(type: ContentType) {
  switch (type) {
    case 'news':
      return Newspaper;
    case 'video':
      return Video;
    case 'research':
      return FlaskConical;
    case 'education':
      return BookOpen;
  }
}

export const EditorialCard = memo(function EditorialCard({
  item,
  variant = 'standard',
}: EditorialCardProps) {
  const typeMeta = CONTENT_TYPE_META[item.contentType];
  const topicMeta = CONTENT_TOPIC_META[item.topic];
  const TypeIcon = getContentTypeIcon(item.contentType);
  const href = `/konten/${item.slug}`;

  if (variant === 'featured') {
    return (
      <article className="group relative flex flex-col justify-between bg-surface-white rounded-2xl overflow-hidden border border-border-subtle/70 shadow-sm hover:shadow-md transition-all duration-200 h-full">
        <Link
          to={href}
          className="relative w-full aspect-[16/10] bg-primary overflow-hidden block focus-visible:outline-2 focus-visible:outline-primary"
          aria-label={`Baca ${item.title}`}
        >
          <ResilientImage
            src={item.thumbnailUrl}
            alt={item.thumbnailAlt}
            width={960}
            height={600}
            fetchPriority="high"
            className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
            fallbackLabel={item.title}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary/85 via-primary/25 to-transparent" />

          <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-display text-[10px] font-bold uppercase tracking-wider ${typeMeta.badgeClass}`}
              >
                <TypeIcon className="w-3 h-3" aria-hidden="true" />
                <span>{typeMeta.shortLabel}</span>
              </span>
              {item.isTrending && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase tracking-wider">
                  <Flame className="w-3 h-3" aria-hidden="true" />
                  <span>Trending</span>
                </span>
              )}
            </div>

            <span className="px-2.5 py-1 rounded-md bg-primary/80 backdrop-blur-sm text-surface-white font-mono text-[10px] font-semibold uppercase tracking-wider">
              {topicMeta.label}
            </span>
          </div>

          {item.contentType === 'video' && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="w-14 h-14 rounded-full bg-surface-white/95 text-primary flex items-center justify-center shadow-xl group-hover:scale-105 transition-transform">
                <Play className="w-6 h-6 fill-primary ml-0.5" aria-hidden="true" />
              </span>
            </div>
          )}

          <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 text-surface-white/90 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-volt-accent" aria-hidden="true" />
              <span>{formatRelativeEditorialTime(item.publishedAt)}</span>
              <span>·</span>
              <span>
                {item.contentType === 'video' && item.videoDuration
                  ? item.videoDuration
                  : `${item.readTimeMinutes} mnt baca`}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5 text-volt-accent" aria-hidden="true" />
              <span className="tabular-nums">{item.viewCount.toLocaleString('id-ID')}</span>
            </span>
          </div>
        </Link>

        <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between gap-4">
          <div className="flex flex-col gap-2.5">
            <Link to={href} className="block group/title">
              <h3 className="font-display text-xl sm:text-2xl font-bold text-on-surface leading-snug tracking-tight group-hover/title:underline text-balance">
                {item.title}
              </h3>
            </Link>
            <p className="text-sm text-on-surface-variant leading-relaxed line-clamp-3">
              {item.excerpt}
            </p>
          </div>

          <div className="pt-3.5 border-t border-border-subtle/60 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-[11px] font-mono text-text-muted">
              {item.generatedByAgent && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container text-on-surface font-semibold">
                  <Sparkles className="w-3 h-3 text-secondary" aria-hidden="true" />
                  <span>Daily AI Agent</span>
                </span>
              )}
              <span className="truncate max-w-[200px]">{item.sourceName}</span>
            </div>

            <Link
              to={href}
              className="inline-flex items-center gap-1 font-display text-xs font-bold uppercase tracking-wider text-primary hover:translate-x-0.5 transition-transform"
            >
              <span>{item.contentType === 'video' ? 'Tonton Ringkasan' : 'Baca Lengkap'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col bg-surface-white rounded-xl overflow-hidden shadow-xs border border-border-subtle/60 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md h-full">
      <Link
        to={href}
        className="relative w-full aspect-[16/10] bg-surface-container overflow-hidden block focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={`Buka ${item.title}`}
      >
        <ResilientImage
          src={item.thumbnailUrl}
          alt={item.thumbnailAlt}
          width={640}
          height={400}
          loading="lazy"
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
          fallbackLabel={item.title}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-primary/55 via-transparent to-transparent" />

        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-display text-[10px] font-bold uppercase tracking-wider ${typeMeta.badgeClass}`}
          >
            <TypeIcon className="w-3 h-3" aria-hidden="true" />
            <span>{typeMeta.shortLabel}</span>
          </span>
          {item.isTrending && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-volt-accent text-primary font-mono text-[9px] font-bold uppercase">
              <Flame className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Hot</span>
            </span>
          )}
        </div>

        {item.contentType === 'video' && (
          <>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="w-10 h-10 rounded-full bg-surface-white/95 text-primary flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                <Play className="w-4 h-4 fill-primary ml-0.5" aria-hidden="true" />
              </span>
            </div>
            {item.videoDuration && (
              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-primary/85 text-surface-white font-mono text-[10px] font-bold tabular-nums">
                {item.videoDuration}
              </span>
            )}
          </>
        )}
      </Link>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-text-muted uppercase tracking-wider">
            <span className="font-semibold text-on-surface-variant">{topicMeta.label}</span>
            <span>{formatRelativeEditorialTime(item.publishedAt)}</span>
          </div>

          <Link to={href} className="block">
            <h3 className="font-display text-sm sm:text-[15px] font-bold text-on-surface leading-snug line-clamp-2 group-hover:underline">
              {item.title}
            </h3>
          </Link>

          <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-2">
            {item.excerpt}
          </p>
        </div>

        <div className="pt-2.5 border-t border-border-subtle/50 flex items-center justify-between gap-2 text-[11px] font-mono text-text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3" aria-hidden="true" />
            <span>{item.readTimeMinutes} mnt</span>
            <span>·</span>
            <Eye className="w-3 h-3" aria-hidden="true" />
            <span className="tabular-nums">{item.viewCount.toLocaleString('id-ID')}</span>
          </span>
          <Link
            to={href}
            aria-label={`Baca ${item.title}`}
            className="inline-flex items-center gap-0.5 font-display text-[11px] font-bold text-primary"
          >
            <span>Buka</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
});
