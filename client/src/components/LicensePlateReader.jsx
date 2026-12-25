import { useCallback, useEffect, useRef, useState } from 'react';
import { xhrRequest } from '../api/xhr.js';
import { ProgressBar, ModeBadge } from './ui.jsx';
import { toJpeg } from '../utils/image.js';

export const SAMPLE_PLATES = ['1234_AB-7', '4567_OP-6', '1470_CM-7', '3690_PA-7', '7777_XX-7'];
const MAX_SIZE = 5 * 1024 * 1024;
const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp'];

export function recognizePlateImage(file, onUploadProgress) {
  const form = new FormData();
  form.append('image', file, file.name || 'image.png');
  return xhrRequest({ method: 'POST', url: '/api/ai/plate', data: form, onUploadProgress, timeout: 90000 });
}

export async function loadSampleFile(name) {
  const res = await fetch(`/samples/${name}.png`);
  if (!res.ok) throw new Error('Демо-изображение не найдено');
  const blob = await res.blob();
  return new File([blob], `${name}.png`, { type: 'image/png' });
}


export default function LicensePlateReader({ onPlateDetect = () => {}, disabled = false, title = 'Распознавание номера' }) {
  const fileInputRef = useRef(null);
  const requestRef = useRef(null);
  const previewUrlRef = useRef(null);

  const [preview, setPreview] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('idle'); 
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(
    () => () => {
      requestRef.current?.abort();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const setPreviewFile = (file) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = URL.createObjectURL(file);
    setPreview(previewUrlRef.current);
  };

  const recognize = useCallback(
    async (file) => {
      if (!file) return;
      if (!ACCEPT.includes(file.type)) {
        setError('Поддерживаются изображения JPG, PNG, WEBP, BMP');
        setStage('error');
        return;
      }
      if (file.size > MAX_SIZE) {
        setError('Файл больше 5 МБ');
        setStage('error');
        return;
      }

      let jpeg;
      try {
        jpeg = await toJpeg(file);
      } catch (err) {
        setError(err.message);
        setStage('error');
        return;
      }

      setPreviewFile(jpeg);
      setError('');
      setResult(null);
      setProgress(0);
      setStage('uploading');

      const req = recognizePlateImage(jpeg, ({ percent }) => {
        setProgress(percent);
        if (percent >= 100) setStage('processing');
      });
      requestRef.current = req;
      try {
        const data = await req.promise;
        setResult(data);
        setStage('done');
        if (data.plate) onPlateDetect(data);
        else setError('Номер на изображении не найден — введите его вручную');
      } catch (err) {
        if (err.name === 'AbortError') {
          setStage('idle');
          return;
        }
        setError(err.message);
        setStage('error');
      } finally {
        requestRef.current = null;
      }
    },
    [onPlateDetect],
  );

  const handleFileChange = (e) => {
    recognize(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setDragOver(true);
  };
  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (!disabled) recognize(e.dataTransfer.files?.[0]);
  };

  const handlePaste = (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (item) recognize(item.getAsFile());
  };

  const handleSample = async (name) => {
    try {
      recognize(await loadSampleFile(name));
    } catch (err) {
      setError(err.message);
    }
  };

  const busy = stage === 'uploading' || stage === 'processing';

  return (
    <section className="plate-reader panel" onPaste={handlePaste}>
      <h2 className="panel__title">{title}</h2>

      <div
        className={`dropzone${dragOver ? ' dropzone--active' : ''}${disabled ? ' dropzone--disabled' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => !disabled && !busy && fileInputRef.current?.click()}
        onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-label="Загрузить фото номера"
      >
        {preview ? (
          <img src={preview} alt="Предпросмотр" className="dropzone__preview" />
        ) : (
          <div className="dropzone__hint">
            <strong>Перетащите фото автомобиля</strong>
            <span>или нажмите для выбора · Ctrl+V из буфера · JPG/PNG до 5 МБ</span>
          </div>
        )}
        {busy && <div className="dropzone__scan" aria-hidden="true" />}
      </div>
      <input ref={fileInputRef} type="file" accept={ACCEPT.join(',')} hidden onChange={handleFileChange} />

      {busy && (
        <div className="plate-reader__controls">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => requestRef.current?.abort()}>
            Отменить
          </button>
        </div>
      )}

      <div className="plate-reader__samples">
        <span className="muted">Демо-снимки:</span>
        {SAMPLE_PLATES.map((name) => (
          <button key={name} type="button" className="chip" onClick={() => handleSample(name)} disabled={disabled || busy}>
            {name.replace('_', ' ')}
          </button>
        ))}
      </div>

      {stage !== 'idle' && stage !== 'error' && (
        <ProgressBar
          value={stage === 'uploading' ? progress : 100}
          label={stage === 'uploading' ? `Загрузка ${progress}%` : stage === 'processing' ? 'Распознавание…' : 'Готово'}
          variant={stage === 'done' ? 'success' : 'accent'}
        />
      )}
      {error && <div className="alert alert--error">{error}</div>}

      {result && (
        <div className="plate-result">
          <div className="plate-result__head">
            <ModeBadge mode={result.mode} />
            <span className="muted">уверенность {result.confidence}%</span>
          </div>
          {result.plate ? (
            <div className={`plate-display${result.registered ? '' : ' plate-display--unknown'}`}>{result.plate}</div>
          ) : (
            <div className="muted">Номер не найден</div>
          )}
          <div className={result.registered ? 'text-success' : 'text-danger'}>
            {result.plate && (result.registered ? '✓ Автомобиль зарегистрирован' : '✗ Автомобиль не зарегистрирован')}
          </div>
          {result.candidates?.length > 1 && (
            <div className="plate-result__candidates">
              Другие варианты:{' '}
              {result.candidates.slice(1).map((c) => (
                <button key={c.plate} type="button" className="chip" onClick={() => onPlateDetect({ ...result, plate: c.plate })}>
                  {c.plate}
                </button>
              ))}
            </div>
          )}
          {result.note && <div className="form-field__hint">{result.note}</div>}
        </div>
      )}
    </section>
  );
}
