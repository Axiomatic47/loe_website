// src/components/ImageEnhancedMarkdownRenderer.tsx - Enhanced with better debugging and path resolution
import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '@/components/ui/button';
import { Code, Eye, Copy, Check, ZoomIn, X, AlertCircle, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useModalWindow } from '@/hooks/useModalWindow';
import { liftMath, rehypeArticle } from '@/utils/markdownExtras';
import { typesetMath } from '@/utils/mathjax';
import { enhancedResolveImagePath, testImagePath } from '@/utils/imageDebugHelper';

// For MathJax approach
declare global {
  interface Window {
    MathJax: any;
  }
}

interface ImageData {
  src: string;
  alt: string;
  caption?: string;
  position: 'top' | 'middle' | 'bottom' | 'inline';
}

interface ImageEnhancedMarkdownProps {
  content: string;
  images?: ImageData[];
  className?: string;
  showToggle?: boolean;
}

// Enhanced image path resolution with comprehensive debugging
const resolveImagePath = (src: any): string => {
  return enhancedResolveImagePath(src);
};

// Enhanced Image Component with better error handling and auto-fallback
const EnhancedImage: React.FC<{
  src: any;
  alt: string;
  caption?: string;
  className?: string;
  onClick?: () => void;
  onError?: (src: string) => void;
  onLoad?: (src: string) => void;
}> = ({ src, alt, caption, className, onClick, onError, onLoad }) => {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [currentSrc, setCurrentSrc] = useState(() => resolveImagePath(src));
  const [retryCount, setRetryCount] = useState(0);
  const [fallbackPaths, setFallbackPaths] = useState<string[]>([]);

  // Resolve the image path when src changes
  useEffect(() => {
    const resolvedSrc = resolveImagePath(src);
    setCurrentSrc(resolvedSrc);
    setImageError(false);
    setImageLoaded(false);
    setRetryCount(0);

    // Generate fallback paths in development
    if (process.env.NODE_ENV !== 'production' && resolvedSrc) {
      const filename = resolvedSrc.split('/').pop() || '';
      const fallbacks = [
        resolvedSrc,
        `/uploads/general/${filename}`,
        `/uploads/manuscript/${filename}`,
        `/uploads/data/${filename}`,
        `/uploads/timeline/${filename}`,
        `/uploads/map/${filename}`
      ];
      setFallbackPaths(fallbacks);
    }
  }, [src]);

  const handleImageError = async () => {
    console.error('❌ Image failed to load:', { originalSrc: src, resolvedSrc: currentSrc, retryCount });

    // Try fallback paths in development
    if (process.env.NODE_ENV !== 'production' && fallbackPaths.length > retryCount + 1) {
      const nextFallback = fallbackPaths[retryCount + 1];
      console.log(`🔄 Trying fallback ${retryCount + 1}: ${nextFallback}`);

      const exists = await testImagePath(nextFallback);
      if (exists) {
        setCurrentSrc(nextFallback);
        setRetryCount(retryCount + 1);
        setImageError(false);
        console.log(`✅ Fallback successful: ${nextFallback}`);
        return;
      }
    }

    setImageError(true);
    if (onError) {
      onError(currentSrc);
    }
  };

  const handleImageLoad = () => {
    setImageLoaded(true);
    setImageError(false);
    if (onLoad) {
      onLoad(currentSrc);
    }
  };

  const retryLoad = () => {
    setImageError(false);
    setImageLoaded(false);
    // Force reload by adding timestamp
    const newSrc = currentSrc.includes('?')
      ? `${currentSrc}&retry=${Date.now()}`
      : `${currentSrc}?retry=${Date.now()}`;
    setCurrentSrc(newSrc);
  };

  if (!currentSrc) {
    return (
      <div className="w-full h-48 bg-card border border-yellow-500/50 rounded flex flex-col items-center justify-center text-yellow-300 p-4">
        <AlertCircle className="h-8 w-8 mb-2" />
        <span className="text-sm text-center">Invalid image source</span>
        <span className="text-xs text-center mt-1 opacity-75">
          Original: {JSON.stringify(src)}
        </span>
      </div>
    );
  }

  if (imageError) {
    return (
      <div className="w-full h-48 bg-card border border-red-500/50 rounded flex flex-col items-center justify-center text-red-300 p-4">
        <AlertCircle className="h-8 w-8 mb-2" />
        <span className="text-sm text-center mb-2">Image failed to load</span>
        <span className="text-xs text-center mb-3 opacity-75 break-all">
          {currentSrc}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="bg-red-900/30 border-red-500/50 text-red-300 hover:bg-red-900/50"
            onClick={retryLoad}
          >
            <RefreshCw className="h-3 w-3 mr-1" />
            Retry
          </Button>
          {process.env.NODE_ENV !== 'production' && retryCount < fallbackPaths.length - 1 && (
            <Button
              variant="outline"
              size="sm"
              className="bg-primary/10 border-primary/30 text-primary hover:bg-primary/15"
              onClick={() => handleImageError()}
            >
              Try Fallback
            </Button>
          )}
        </div>
        {process.env.NODE_ENV !== 'production' && (
          <details className="mt-2 w-full">
            <summary className="text-xs cursor-pointer">Debug Info</summary>
            <pre className="text-xs mt-1 bg-card/80 p-2 rounded max-w-full overflow-auto">
              {JSON.stringify({
                original: src,
                resolved: currentSrc,
                retryCount,
                fallbacksAvailable: fallbackPaths.length
              }, null, 2)}
            </pre>
          </details>
        )}
      </div>
    );
  }

  return (
    <span className="relative group block">
      <img
        src={currentSrc}
        alt={alt}
        className={cn("transition-all duration-200", className)}
        onClick={onClick}
        onError={handleImageError}
        onLoad={handleImageLoad}
        loading="lazy"
      />
      {!imageLoaded && (
        <span className="absolute inset-0 bg-card flex items-center justify-center">
          <span className="animate-spin h-6 w-6 border-2 border-white border-t-transparent rounded-full"></span>
        </span>
      )}
      {caption && (
        <span className="block p-3 bg-card text-sm text-foreground/90 text-center">{caption}</span>
      )}
    </span>
  );
};

// Enhanced Image Gallery Component
const ImageGallery: React.FC<{ images: ImageData[]; position: string }> = ({ images, position }) => {
  const [selectedImage, setSelectedImage] = useState<ImageData | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Filter images for this position with better validation
  const filteredImages = images.filter(img => {
    const hasValidSrc = img.src && (typeof img.src === 'string' || typeof img.src === 'object');
    const hasCorrectPosition = img.position === position;

    if (process.env.NODE_ENV !== 'production') {
      console.log(`🖼️ Image filter check [${position}]:`, {
        img,
        hasValidSrc,
        hasCorrectPosition,
        srcType: typeof img.src
      });
    }

    return hasValidSrc && hasCorrectPosition;
  });

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`🖼️ ImageGallery [${position}] rendered with ${filteredImages.length} images`);
    }
  }, [filteredImages, position]);

  const closeModal = () => {
    setSelectedImage(null);
    setIsModalOpen(false);
  };
  const modalBox = useModalWindow<HTMLDivElement>(isModalOpen, closeModal);

  if (filteredImages.length === 0) {
    return null;
  }

  const openModal = (image: ImageData) => {
    setSelectedImage(image);
    setIsModalOpen(true);
  };

  return (
    <>
      <div className={cn(
        "my-6",
        filteredImages.length === 1 ? "flex justify-center" : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
      )}>
        {filteredImages.map((image, index) => (
          <div key={`${position}-${index}`} className="relative group">
            <div className="bg-card/80 rounded-lg border border-border overflow-hidden hover:border-border transition-all duration-200 shadow-lg">
              <EnhancedImage
                src={image.src}
                alt={image.alt}
                caption={image.caption}
                className="w-full h-48 object-cover cursor-pointer transition-all duration-200 hover:scale-105"
                onClick={() => openModal(image)}
              />
              <div className="absolute inset-0 bg-card opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-card text-foreground border-border hover:bg-card"
                  onClick={() => openModal(image)}
                >
                  <ZoomIn className="h-4 w-4 mr-2" />
                  View
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Enhanced Modal */}
      {isModalOpen && selectedImage && (
        <div
          className="fixed inset-0 bg-black/90 flex items-center justify-center p-4 z-[9999]"
          onClick={closeModal}
        >
          <div ref={modalBox} role="dialog" aria-modal="true" aria-label={selectedImage.caption || selectedImage.alt || 'Picture'} className="relative max-w-4xl max-h-[90vh] w-full" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="outline"
              size="icon"
              className="absolute top-4 right-4 z-[10000] bg-card text-foreground border-border hover:bg-card"
              onClick={closeModal}
              data-window-close
              aria-label="Close picture"
            >
              <X className="h-4 w-4" />
            </Button>

            <div className="bg-card/80 rounded-lg border border-border overflow-hidden shadow-2xl">
              <EnhancedImage
                src={selectedImage.src}
                alt={selectedImage.alt}
                caption={selectedImage.caption}
                className="w-full h-auto max-h-[70vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// Enhanced Inline Image Component
const InlineImageRenderer: React.FC<{ images: ImageData[] }> = ({ images }) => {
  const inlineImages = images.filter(img =>
    img.position === 'inline' && img.src
  );

  if (inlineImages.length === 0) return null;

  return (
    <>
      {inlineImages.map((image, index) => (
        <span key={`inline-${index}`} className="inline-block mx-2 my-1 relative group">
          <EnhancedImage
            src={image.src}
            alt={image.alt}
            className="inline h-8 w-auto rounded border border-border hover:border-white/50 transition-colors cursor-pointer"
          />
        </span>
      ))}
    </>
  );
};

const ImageEnhancedMarkdownRenderer: React.FC<ImageEnhancedMarkdownProps> = ({
  content,
  images = [],
  className = "",
  showToggle = true
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'rendered' | 'raw'>('rendered');
  const [copySuccess, setCopySuccess] = useState(false);

  // Enhanced debug logging
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      console.log('🎨 ImageEnhancedMarkdownRenderer:', {
        contentLength: content.length,
        imagesCount: images.length,
        processedImages: images.map((img, index) => ({
          index,
          src: img.src,
          resolvedSrc: resolveImagePath(img.src),
          alt: img.alt,
          position: img.position
        }))
      });
    }
  }, [content, images]);

  // The article as markdown reads it: formulas lifted out, and put back untouched after it (src/utils/markdownExtras.ts).
  const article = useMemo(() => {
    const { text, formulas } = liftMath(content);
    return { text, formulas, plugins: [rehypeArticle(formulas)] };
  }, [content]);

  // MathJax is loaded ON DEMAND, and only for an article that holds a formula
  // (court-doc PDF pages never pay the ~1 MB cost).
  useEffect(() => {
    if (viewMode !== 'rendered' || !article.formulas.length || !containerRef.current) return;
    return typesetMath(containerRef.current);
  }, [article, viewMode]);

  // Copy to clipboard function
  const handleCopyRaw = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = content;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  };

// Replace your customComponents section with this version using much softer colors:

const customComponents = {
  span: ({ node, className, children, ...props }: any) => {
    if (className?.includes('logic-expression')) {
      return <span className={className} {...props}>{children}</span>;
    }
    return <span className={className} {...props}>{children}</span>;
  },
  div: ({ node, className, children, ...props }: any) => {
    if (className?.includes('logic-expression') || className?.includes('logic-block')) {
      return <div className={className} {...props}>{children}</div>;
    }
    return <div className={className} {...props}>{children}</div>;
  },
  p: ({ node, children, ...props }: any) => (
    <p className="mb-4 leading-relaxed text-muted-foreground" {...props}>
      {children}
      <InlineImageRenderer images={images} />
    </p>
  ),
  h1: ({ node, ...props }: any) => <h1 className="text-3xl font-serif mb-6 text-foreground/90  font-bold" {...props} />,
  h2: ({ node, ...props }: any) => <h2 className="text-2xl font-serif mb-4 text-foreground/90  font-bold" {...props} />,
  h3: ({ node, ...props }: any) => <h3 className="text-xl font-serif mb-3 text-foreground/90  font-semibold" {...props} />,
  h4: ({ node, ...props }: any) => <h4 className="text-lg font-serif mb-2 text-foreground/90  font-semibold" {...props} />,
  ul: ({ node, ...props }: any) => <ul className="list-disc pl-6 mb-4 text-muted-foreground" {...props} />,
  ol: ({ node, ...props }: any) => <ol className="list-decimal pl-6 mb-4 text-muted-foreground" {...props} />,
  li: ({ node, ...props }: any) => <li className="mb-2 text-muted-foreground leading-relaxed" {...props} />,
  blockquote: ({ node, ...props }: any) => (
    <blockquote className="border-l-4 border-border pl-4 italic my-6 text-muted-foreground/80 bg-secondary/40 p-4 rounded-r-lg shadow-sm" {...props} />
  ),
  a: ({ node, ...props }: any) => (
    <a className="text-primary hover:text-primary/80 underline underline-offset-2 decoration-1 transition-colors" {...props} />
  ),
  em: ({ node, ...props }: any) => <em className="italic text-muted-foreground font-medium" {...props} />,
  strong: ({ node, ...props }: any) => <strong className="font-bold text-foreground/90" {...props} />,
  // code within a line; inside a block (`pre`) it takes the block's own look
  code: ({ node, className, ...props }: any) => (
    <code
      className={cn(
        "bg-card/60 px-1.5 py-0.5 rounded text-[0.9em] text-foreground font-mono border border-border [overflow-wrap:anywhere]",
        "[pre_&]:bg-transparent [pre_&]:p-0 [pre_&]:border-0 [pre_&]:text-[1em] [pre_&]:[overflow-wrap:normal]",
        className
      )}
      {...props}
    />
  ),
  pre: ({ node, children, ...props }: any) => (
    <pre className="my-4 bg-card/60 p-4 rounded-lg text-sm overflow-x-auto text-foreground font-mono border border-border" {...props}>
      {children}
    </pre>
  ),
  table: ({ node, ...props }: any) => (
    <div className="overflow-x-auto my-6 rounded-lg border border-border">
      <table className="min-w-full" {...props} />
    </div>
  ),
  thead: ({ node, ...props }: any) => <thead className="bg-secondary/40" {...props} />,
  tbody: ({ node, ...props }: any) => <tbody className="divide-y divide-white/20" {...props} />,
  tr: ({ node, ...props }: any) => <tr className="hover:bg-secondary/60 transition-colors" {...props} />,
  th: ({ node, ...props }: any) => (
    <th className="border-b border-border px-4 py-3 text-left text-foreground/90 font-semibold bg-card/60" {...props} />
  ),
  td: ({ node, ...props }: any) => (
    <td className="px-4 py-3 text-muted-foreground border-b border-border" {...props} />
  ),
  // a task list's box is a mark, not a control: it says which
  input: ({ node, ...props }: any) => <input {...props} aria-label={props.checked ? 'Done' : 'Not done'} />,
  hr: ({ node, ...props }: any) => <hr className="my-8 border-border border-t-2" {...props} />,
  img: ({ node, ...props }: any) => (
    <EnhancedImage
      {...props}
      className="max-w-full h-auto rounded-lg shadow-lg my-4 border border-border"
    />
  ),
};

  return (
    <div ref={containerRef} className={`formal-logic-content ${className}`}>
      {/* Toggle Controls */}
      {showToggle && (
        <div className="flex items-center justify-between mb-4 p-3 bg-secondary/40 rounded-lg border border-border">
          <div className="flex items-center gap-2">
            <span className="text-sm text-foreground/90">View Mode:</span>
            <div className="flex items-center gap-1">
              <Button
                variant={viewMode === 'rendered' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('rendered')}
                className={cn(
                  "text-xs h-8",
                  viewMode === 'rendered'
                    ? "bg-blue-600 text-foreground hover:bg-blue-700"
                    : "text-foreground/90 hover:bg-secondary/60 hover:text-foreground"
                )}
              >
                <Eye className="h-3 w-3 mr-1" />
                Rendered
              </Button>
              <Button
                variant={viewMode === 'raw' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setViewMode('raw')}
                className={cn(
                  "text-xs h-8",
                  viewMode === 'raw'
                    ? "bg-blue-600 text-foreground hover:bg-blue-700"
                    : "text-foreground/90 hover:bg-secondary/60 hover:text-foreground"
                )}
              >
                <Code className="h-3 w-3 mr-1" />
                Raw Markdown
              </Button>
            </div>
          </div>

          {viewMode === 'raw' && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyRaw}
              className={cn(
                "text-xs h-8 border-border",
                copySuccess
                  ? "bg-green-600 border-green-500 text-foreground"
                  : "bg-card/60 text-foreground/90 hover:bg-card hover:text-foreground"
              )}
            >
              {copySuccess ? (
                <>
                  <Check className="h-3 w-3 mr-1" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3 mr-1" />
                  Copy Raw
                </>
              )}
            </Button>
          )}
        </div>
      )}

      {/* Debug info in development */}
      {process.env.NODE_ENV !== 'production' && images.length > 0 && (
        <div className="mb-4 p-2 bg-blue-900/20 border border-blue-500/30 rounded text-xs text-blue-200">
          <strong>Debug:</strong> Found {images.length} images -
          {images.filter(img => img.position === 'top').length} top,
          {images.filter(img => img.position === 'middle').length} middle,
          {images.filter(img => img.position === 'bottom').length} bottom,
          {images.filter(img => img.position === 'inline').length} inline
        </div>
      )}

      {/* Content Display */}
      {viewMode === 'raw' ? (
        <div className="relative">
          <pre className={cn(
            "whitespace-pre-wrap font-mono text-sm leading-relaxed",
            "bg-card/80 p-4 rounded-lg border border-border",
            "text-foreground overflow-x-auto max-h-96 overflow-y-auto",
            "scrollbar-thin scrollbar-thumb-white/20 scrollbar-track-transparent",
            "select-all"
          )}>
            <code className="text-foreground">{content}</code>
          </pre>

          <div className="mt-2 text-xs text-muted-foreground/80 text-right">
            {content.length} characters • {content.split('\n').length} lines
          </div>
        </div>
      ) : (
        <div className="prose prose-lg max-w-none">
          {/* Top Images */}
          <ImageGallery images={images} position="top" />

          {/* Main Content */}
          {/* rehype-raw removed 2026-07: the content corpus contains no raw
              HTML, and unsanitized passthrough was a stored-XSS hole the
              moment content sourcing changes. react-markdown escapes raw
              HTML by default. */}
          {/* keyed by its text: MathJax rewrites the formulas' nodes, so another
              depth of the article is a new element, never a patch of this one */}
          <div key={content} className="tex2jax_ignore">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={article.plugins}
              components={customComponents}
            >
              {article.text}
            </ReactMarkdown>
          </div>

          {/* Middle Images */}
          <ImageGallery images={images} position="middle" />

          {/* Bottom Images */}
          <ImageGallery images={images} position="bottom" />
        </div>
      )}
    </div>
  );
};

export default ImageEnhancedMarkdownRenderer;