import { useTamboComponentState } from '@tambo-ai/react';
import { ActionBar } from '../shared';
import type { Action } from '../../../shared/types';
import { runAuriActionFallback } from '../domain/auriActionFallback';

export interface GalleryImage {
  src: string;
  caption?: string;
}

export interface ImageGalleryProps {
  title?: string;
  images: GalleryImage[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function ImageGallery({
  title: initialTitle,
  images: initialImages,
  onAction,
}: ImageGalleryProps) {
  const [title = initialTitle || 'Gallery'] = useTamboComponentState<string>(
    'title',
    initialTitle || 'Gallery',
    initialTitle || 'Gallery',
  );
  const [images = initialImages] = useTamboComponentState<GalleryImage[]>(
    'images',
    initialImages,
    initialImages,
  );

  const actions: Action[] = [
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ];

  const handleAction = (actionId: string) => {
    if (!onAction) {
      runAuriActionFallback(actionId);
      return;
    }
    onAction(actionId);
  };

  return (
    <div className="domain-component image-gallery">
      <header className="component-header">
        <span className="type-icon">G</span>
        <div className="type-info">
          <h2>{title}</h2>
          <span className="hint">{images.length} images</span>
        </div>
      </header>

      <div className="component-body">
        <div className="gallery-grid">
          {images.slice(0, 12).map((img, idx) => (
            <figure key={idx} className="gallery-item">
              <img src={img.src} alt={img.caption || `image-${idx}`} />
              {img.caption ? <figcaption>{img.caption}</figcaption> : null}
            </figure>
          ))}
        </div>
        {images.length > 12 && (
          <div className="more-items">Showing first 12 images</div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
