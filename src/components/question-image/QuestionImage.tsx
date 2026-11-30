import { useEffect, useState, type CSSProperties } from 'react';
import type { Question } from '../../models/question.model';
import { auth } from '../../services/firebase';
import './question-image.css';

function AuthenticatedImage({ src, alt, className, style }: {
  src: string;
  alt: string;
  className: string;
  style?: CSSProperties;
}) {
  const protectedMedia = src.startsWith('/api/question-media');
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(protectedMedia ? null : src);

  useEffect(() => {
    if (!protectedMedia) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    void (async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      const response = await fetch(src, {
        headers: { Authorization: `Bearer ${await currentUser.getIdToken()}` },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('protected-image-unavailable');
      objectUrl = URL.createObjectURL(await response.blob());
      setResolvedSrc(objectUrl);
    })().catch(() => undefined);
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [protectedMedia, src]);

  if (!resolvedSrc) return <span className="question-image-placeholder" aria-label={`Cargando ${alt.toLowerCase()}`} />;
  return <img className={className} src={resolvedSrc} alt={alt} loading="lazy" style={style} />;
}

export function QuestionImage({ question }: { question: Question }) {
  const images = question.images?.length
    ? question.images
    : question.imageUrl ? [{ url: question.imageUrl }] : [];
  if (!images.length) return null;

  return (
    <div className="question-images">
      {images.map((image, index) => <AuthenticatedImage
        key={`${image.url}-${index}`}
        className="question-image"
        src={image.url}
        alt={`Gráfico ${index + 1} de la pregunta ${question.number}`}
        style={image.widthPercent
          ? { maxWidth: `${image.widthPercent}%` }
          : question.imageWidth ? { maxWidth: `${question.imageWidth}px` } : undefined}
      />)}
    </div>
  );
}

export function OptionImage({ question, optionKey }: { question: Question; optionKey: string }) {
  const image = question.optionImages?.[optionKey];
  if (!image) return null;

  return (
    <AuthenticatedImage
      className="question-image question-image--option"
      src={image.url}
      alt={`Alternativa ${optionKey} de la pregunta ${question.number}`}
      style={image.widthPercent
        ? { maxWidth: `${image.widthPercent}%` }
        : image.width ? { maxWidth: `${image.width}px` } : undefined}
    />
  );
}
