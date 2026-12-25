import { useCallback, useState } from 'react';

/**
 * Управление формой: значения, ошибки клиентской валидации, ошибки с сервера.
 * @param {object} initial начальные значения
 * @param {(values) => object} validate функция валидации → { поле: 'сообщение' }
 */
export function useForm(initial, validate) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // onChange: обновление значения; при уже показанной ошибке — перепроверка на лету.
  const handleChange = useCallback(
    (e) => {
      const { name, type, value, checked } = e.target;
      setValues((prev) => {
        const next = { ...prev, [name]: type === 'checkbox' ? checked : value };
        if (touched[name]) setErrors((errs) => ({ ...errs, [name]: validate(next)[name] }));
        return next;
      });
    },
    [touched, validate],
  );

  const setField = useCallback((name, value) => setValues((prev) => ({ ...prev, [name]: value })), []);

  // onBlur: валидация поля при уходе фокуса.
  const handleBlur = useCallback(
    (e) => {
      const { name } = e.target;
      setTouched((t) => ({ ...t, [name]: true }));
      setErrors((errs) => ({ ...errs, [name]: validate(values)[name] }));
    },
    [validate, values],
  );

  // onSubmit: полная проверка, затем отправка; ошибки сервера раскладываются по полям.
  const handleSubmit = useCallback(
    (onValid, onError) => async (e) => {
      e?.preventDefault();
      const errs = validate(values);
      setErrors(errs);
      setTouched(Object.fromEntries(Object.keys(values).map((k) => [k, true])));
      if (Object.keys(errs).length) {
        onError?.(new Error('Исправьте ошибки в форме'));
        return;
      }
      setSubmitting(true);
      try {
        await onValid(values);
      } catch (err) {
        if (err?.errors && Object.keys(err.errors).length) setErrors((prev) => ({ ...prev, ...err.errors }));
        onError?.(err);
      } finally {
        setSubmitting(false);
      }
    },
    [validate, values],
  );

  const reset = useCallback((next = initial) => {
    setValues(next);
    setErrors({});
    setTouched({});
  }, [initial]);

  const fieldProps = (name) => ({ id: `f-${name}`, name, value: values[name] ?? '', onChange: handleChange, onBlur: handleBlur });

  return { values, errors, setErrors, submitting, handleChange, handleBlur, handleSubmit, setField, setValues, reset, fieldProps };
}
