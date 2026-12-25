
import { config, isIntertraffConfigured } from '../config.js';
import { plateKey } from '../utils/plate.js';
import { Car } from '../models/index.js';

const API_URL = 'https://api.intertraff.ai';
async function checkResponse(response) {
  if (!response.ok) {
    const body = await response.text();

    throw new Error(
      `Intertraff API: HTTP ${response.status}. ${body.slice(0, 500)}`
    );
  }

  return response;
}

async function uploadImage(buffer, mimeType) {
  const form = new FormData();

  form.append(
    'files',
    new Blob([buffer], { type: mimeType }),
    'car-image'
  );

  const response = await fetch(`${API_URL}/UploadJpeg`, {
    method: 'POST',
    headers: {
      'X-API-Key': config.intertraff.apiKey,
    },
    body: form,
    signal: AbortSignal.timeout(30000),
  });

  await checkResponse(response);

  const imageId = (await response.text()).trim();

  if (!imageId) {
    throw new Error('Intertraff не вернул ID загруженного изображения');
  }

  return imageId;
}

async function recognizeIntertraff(buffer, mimeType) {
  const imageId = await uploadImage(buffer, mimeType);

  const params = new URLSearchParams({
    Image_url: imageId,
    GA: config.intertraff.region,
    Detect_license_plate: 'true',
    Read_license_plate: 'true',

    Detect_make_and_model: 'false',
    Detect_vehicle_position: 'false',
    Include_additional_info: 'true',
    Input_size: '416',
  });

  const response = await fetch(
    `${API_URL}/ObjectDetection?${params}`,
    {
      method: 'GET',
      headers: {
        'X-API-Key': config.intertraff.apiKey,
        accept: 'application/json',
      },
      signal: AbortSignal.timeout(30000),
    }
  );

  await checkResponse(response);

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error('Некорректный ответ Intertraff API');
  }

  return data;
}

/**
 *
 * @param {Buffer} buffer Изображение.
 * @param {string} mimeType MIME-тип изображения.
 */
export async function recognizePlate(buffer, mimeType = 'image/jpeg') {
  if (!isIntertraffConfigured()) {
    throw new Error('Не указан INTERTRAFF_API_KEY в server/.env');
  }

  const results = await recognizeIntertraff(buffer, mimeType);

  const detected = results
    .filter((item) => item.lpr)
    .sort((a, b) => {
      const confidence = (item) =>
        item.lprConfidence?.length
          ? item.lprConfidence.reduce((sum, value) => sum + value, 0) /
          item.lprConfidence.length
          : 0;

      return confidence(b) - confidence(a);
    })[0];

  if (!detected) {
    const errors = results
      .map((item) =>
        item.plateRecognizerError || item.plateFinderError
      )
      .filter(Boolean);

    return {
      mode: 'intertraff',
      plate: null,
      confidence: 0,
      candidates: [],
      lines: [],
      registered: false,
      note: errors.join('; ') || 'Номерной знак не обнаружен',
    };
  }

  const plate = detected.lpr
    .toUpperCase()
    .replace(/[^A-ZА-Я0-9]/g, '');

  const confidence = detected.lprConfidence?.length
    ? Math.round(
      (detected.lprConfidence.reduce((sum, value) => sum + value, 0) /
        detected.lprConfidence.length) * 100
    )
    : 0;

  const registered = Boolean(
    await Car.exists({ plateKey: plateKey(plate) })
  );

  const candidate = {
    plate,
    confidence,
    raw: detected.lpr,
    score: 1,
  };

  return {
    mode: 'intertraff',
    plate,
    confidence,
    candidates: [candidate],
    lines: [
      {
        text: detected.lpr,
        confidence,
      },
    ],
    registered,
    note: null,
  };
}