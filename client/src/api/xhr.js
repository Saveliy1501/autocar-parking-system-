import { authHeaders, ApiError } from './http.js';

/**
 * @param {object} opts
 * @param {'GET'|'POST'} [opts.method]
 * @param {string} opts.url           
 * @param {FormData|object} [opts.data]
 * @param {(p:{loaded:number,total:number,percent:number})=>void} [opts.onUploadProgress]
 * @param {(p:{loaded:number,total:number,percent:number})=>void} [opts.onDownloadProgress]
 * @param {number} [opts.timeout]       мс
 * @returns {{promise: Promise<any>, abort: () => void}}
 */
export function xhrRequest({ method = 'GET', url, data, onUploadProgress, onDownloadProgress, timeout = 60000 }) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise((resolve, reject) => {
    xhr.open(method, url, true);
    xhr.responseType = 'json';
    xhr.timeout = timeout;
    Object.entries(authHeaders()).forEach(([k, v]) => xhr.setRequestHeader(k, v));

    const progress = (cb) => (e) => {
      if (!cb) return;
      const total = e.lengthComputable ? e.total : 0;
      cb({ loaded: e.loaded, total, percent: total ? Math.round((e.loaded / total) * 100) : 0 });
    };
    xhr.upload.onprogress = progress(onUploadProgress);
    xhr.onprogress = progress(onDownloadProgress);

    xhr.onload = () => {
      const body = xhr.response ?? {};
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new ApiError(xhr.status, body.message || `Ошибка ${xhr.status}`, body.errors));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Сетевая ошибка: сервер недоступен'));
    xhr.ontimeout = () => reject(new ApiError(0, 'Превышено время ожидания ответа'));
    xhr.onabort = () => reject(Object.assign(new Error('Запрос отменён'), { name: 'AbortError' }));

    if (data instanceof FormData) xhr.send(data);
    else if (data !== undefined) {
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify(data));
    } else xhr.send();
  });
  return { promise, abort: () => xhr.abort() };
}
