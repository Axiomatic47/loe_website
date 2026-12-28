// src/components/MediaGallery.tsx
// The pictures of a section, full width (they are long screenshots), and a
// window that shows them one under the other, opened at the picture pressed.

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { X, Download, Maximize2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useModalWindow } from '@/hooks/useModalWindow';

export interface MediaItem {
  id: string;
  type: 'image' | 'video' | 'document';
  src: string;
  title: string;
  description?: string;
  tags?: string[];
}

interface MediaGalleryProps {
  items: MediaItem[];
  showCategories?: boolean;
  allowDownload?: boolean;
  className?: string;
  layout?: 'grid' | 'masonry' | 'carousel';
  columns?: 1 | 2 | 3 | 4;
}

const extensionOf = (src: string) => /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(src)?.[1].toLowerCase() ?? 'png';

const MediaGallery: React.FC<MediaGalleryProps> = ({
  items,
  allowDownload = true,
  className
}) => {
  // the index of the picture the window was opened at; null = closed
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [imageLoadErrors, setImageLoadErrors] = useState<Set<string>>(new Set());
  // each picture's own size, learned as it loads on the page: the window gives a
  // picture its room before it is drawn, so the one pressed stays where it opened
  const sizes = useRef(new Map<string, { width: number; height: number }>());
  const scroller = useRef<HTMLDivElement>(null);
  const closeModal = () => setOpenAt(null);
  const box = useModalWindow<HTMLDivElement>(openAt !== null, closeModal);

  useEffect(() => {
    if (openAt === null) return;
    const at = scroller.current?.querySelector<HTMLElement>(`[data-picture="${openAt}"]`);
    if (at && scroller.current) scroller.current.scrollTop = openAt === 0 ? 0 : at.offsetTop - 16;
  }, [openAt]);

  const handleImageError = (item: MediaItem) => {
    console.error('MediaGallery: a picture did not load:', item.src);
    setImageLoadErrors(prev => new Set(prev).add(item.id));
  };

  const downloadImage = async (src: string, title: string) => {
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`${response.status}`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.${extensionOf(src)}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error('Failed to download image:', error);
    }
  };

  if (items.length === 0) {
    return (
      <div className={cn(
        "text-center py-8 px-4 bg-secondary/40 rounded-lg border border-border",
        className
      )}>
        <p className="text-muted-foreground">No media items to display</p>
      </div>
    );
  }

  return (
    <div className={cn("w-full", className)}>
      <div className="grid gap-4 grid-cols-1">
        {items.map((item, index) => {
          const hasError = imageLoadErrors.has(item.id);

          return (
            <div
              key={item.id}
              className="relative group overflow-hidden rounded-lg border border-border transition-all duration-200 bg-secondary/40 hover:bg-card/60"
            >
              <button
                type="button"
                className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                onClick={() => setOpenAt(index)}
                aria-label={`Open the picture: ${item.title}`}
              >
                {!hasError ? (
                  <img
                    src={item.src}
                    alt={item.title}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="w-full h-auto object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                    onError={() => handleImageError(item)}
                    onLoad={(e) => sizes.current.set(item.id, { width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
                    style={{ minHeight: '200px' }}
                  />
                ) : (
                  <span className="flex items-center justify-center h-48 text-muted-foreground/80 text-center">
                    <span>
                      <span className="block text-sm">Image unavailable</span>
                      <span className="block text-xs">{item.title}</span>
                      <span className="block text-xs text-muted-foreground/70 mt-1">{item.src}</span>
                    </span>
                  </span>
                )}

                {/* shown on hover and on keyboard focus */}
                <span className="absolute inset-0 bg-black/0 group-hover:bg-card/80 group-focus-within:bg-card/80 transition-colors duration-200 flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" aria-hidden="true">
                  <span className="bg-card rounded-full p-3">
                    <Maximize2 className="w-8 h-8 text-foreground" />
                  </span>
                </span>
                <span className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-4 pr-16 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200" aria-hidden="true">
                  <span className="block text-white text-base font-medium">{item.title}</span>
                  {item.description && (
                    <span className="block text-white/80 text-sm mt-1">{item.description}</span>
                  )}
                </span>
              </button>

              {allowDownload && !hasError && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute top-3 right-3 bg-card text-foreground hover:bg-card opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                  onClick={() => downloadImage(item.src, item.title)}
                  aria-label={`Download ${item.title}`}
                  title="Download"
                >
                  <Download className="w-4 h-4" />
                </Button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-6 text-center text-sm text-muted-foreground/80">
        Showing {items.length} {items.length === 1 ? 'item' : 'items'}
      </div>

      {openAt !== null && (
        <div ref={box} role="dialog" aria-modal="true" aria-label="Pictures of this section" className="fixed inset-0 z-50 bg-black/95 flex flex-col">
          <div className="shrink-0 bg-card border-b border-border p-4">
            <div className="flex items-center justify-between max-w-7xl mx-auto">
              <div className="flex-1 min-w-0">
                <h3 className="text-foreground font-medium text-lg">Documentation Gallery</h3>
                <p className="text-muted-foreground text-sm mt-1">
                  {items.length} {items.length === 1 ? 'image' : 'images, one under the other'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={closeModal}
                data-window-close
                className="text-foreground hover:bg-secondary/60 ml-4"
                aria-label="Close the pictures"
                title="Close (Esc)"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
          </div>

          <div ref={scroller} tabIndex={0} aria-label="The pictures" className="relative flex-1 min-h-0 overflow-auto overscroll-contain p-4 space-y-8 outline-none">
            {items.map((item, index) => {
              const size = sizes.current.get(item.id);
              return (
                <figure key={item.id} data-picture={index} className="relative">
                  <figcaption className="mb-4 px-12 text-center">
                    <span className="block text-white font-medium text-lg">{item.title}</span>
                    {item.description && (
                      <span className="block text-white/75 text-sm mt-1">{item.description}</span>
                    )}
                    <span className="block text-white/60 text-xs mt-1">
                      Image {index + 1} of {items.length}
                    </span>
                  </figcaption>

                  {!imageLoadErrors.has(item.id) ? (
                    <img
                      src={item.src}
                      alt={item.title}
                      width={size?.width}
                      height={size?.height}
                      loading={index === openAt ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-full h-auto object-contain rounded-lg shadow-2xl"
                      onError={() => handleImageError(item)}
                      style={size ? undefined : { minHeight: '200px' }}
                    />
                  ) : (
                    <div className="flex items-center justify-center h-64 bg-card/80 rounded-lg border border-border">
                      <div className="text-center text-muted-foreground/80">
                        <div className="text-sm">Image unavailable</div>
                        <div className="text-xs mt-1">{item.src}</div>
                      </div>
                    </div>
                  )}

                  {allowDownload && !imageLoadErrors.has(item.id) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => downloadImage(item.src, item.title)}
                      className="absolute top-0 right-0 bg-card text-foreground hover:bg-card"
                      aria-label={`Download ${item.title}`}
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                  )}
                </figure>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default MediaGallery;
