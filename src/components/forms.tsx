'use client';

import { useRef, useState, type FormEvent } from 'react';
import { AlertCircle, BookOpen, Check, ChevronDown, Cloud, Eye, EyeOff, LockKeyhole, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { MAX_SOURCE, subjects, type Note, type PdfPage } from '@/lib/study';
import { suggestPart, type PdfPart } from '@/lib/pdf-parts';
import { adjustPages } from '@/lib/document-text';
import { DocumentImport } from './document-import';
import { Dialog, messageFor, type Panel, Spinner, useStudy } from './ui';

function FormError({ text }: { text: string }) {
  return text ? <div role="alert" className="form-error"><AlertCircle size={17} /><span>{text}</span></div> : null;
}

function NoteEditor({ note, part }: { note?: Note; part?: PdfPart }) {
  const { execute, busy, data, go, show, notify, nextPdf, setNextPdf } = useStudy();
  const activePdf = useRef<PdfPart | undefined>(undefined);
  const [choosing, setChoosing] = useState(!!part);
  const previousNote = part ? data.notes.find(n => n.id === nextPdf?.noteId) : undefined;
  const autoTitle = useRef('');
  const [title, setTitle] = useState(note?.title ?? '');
  const [source, setSource] = useState(note?.source ?? '');
  const [pages, setPages] = useState<PdfPage[] | undefined>(note?.pdfPages);
  const [subject, setSubject] = useState(note?.subject ?? previousNote?.subject ?? '');
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const subjectsList = [...new Set([...Object.keys(subjects), ...data.notes.map(n => n.subject)])];
  const willAnalyze = !note || source.trim() !== note.source;
  const hasHistory = note && data.attempts.some(a => a.noteId === note.id);

  function imported(text: string, filename: string, pageMap?: PdfPage[], pdf?: PdfPart) {
    activePdf.current = pdf;
    setSource(text);
    setPages(pageMap);
    const previous = autoTitle.current;
    setTitle(value => !value.trim() || value === previous ? filename : value);
    autoTitle.current = filename;
    setError('');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (reading || busy || choosing) return;
    setError('');
    if (source.trim().length < 12) { setError('Напиши хотя бы одно предложение по теме (от 12 символов).'); return; }
    if (subject === '__new__' && !custom.trim()) { setError('Введи название своего предмета.'); return; }
    try {
      const res = await execute({
        type: 'save', id: note?.id, title, subject: subject === '__new__' ? custom.trim() : subject, source,
        pdfPages: adjustPages(pages, source, source.trim()),
      });
      const pdf = activePdf.current;
      if (pdf && res.noteId && pdf.range.last < pdf.count) {
        const length = pdf.range.last - pdf.range.first + 1;
        setNextPdf({ noteId: res.noteId, file: pdf.file, count: pdf.count, range: suggestPart(pdf.count, pdf.range.last, length) });
      } else if (pdf || (note?.id === nextPdf?.noteId && note && !pages)) setNextPdf(null);
      go(`note/${res.noteId}`);
      notify(note ? 'Изменения сохранены' : 'Разбор и тест готовы');
    } catch (err) { setError(messageFor(err)); }
  }
  return <Dialog title={note ? 'Изменить конспект' : 'Новый конспект'} className="editor-dialog">
    <form className="form editor-form" onSubmit={save}>
      <div className="editor-fields">
        <label className="field">Название
          <input data-focus value={title} onChange={e => setTitle(e.target.value)} maxLength={90} placeholder="Можно оставить пустым" />
        </label>
        <label className="field">Предмет
          <span className="select-wrap"><select value={subject} onChange={e => setSubject(e.target.value)}>
            <option value="">Автоопределение</option>
            {subjectsList.map(name => <option key={name}>{name}</option>)}
            <option value="__new__">+ Свой предмет</option>
          </select><ChevronDown size={16} /></span>
        </label>
      </div>
      {subject === '__new__' && <label className="field">Свой предмет<input maxLength={35} value={custom} onChange={e => setCustom(e.target.value)} placeholder="Например, «Искусство»" /></label>}
      <DocumentImport initialPart={part} onChoosing={setChoosing} disabled={busy} onReading={value => { setReading(value); if (value) setError(''); }} onImport={imported} />
      {!choosing && <>
      <div className="field text-field">
        <div className="textarea-head">
          <label htmlFor="source">Текст конспекта</label>
          <span className="word-count">{source.length.toLocaleString('ru-RU')} / {MAX_SOURCE.toLocaleString('ru-RU')}</span>
        </div>
        <textarea id="source" value={source} readOnly={reading || busy} onChange={e => {
          const value = e.target.value;
          setPages(adjustPages(pages, source, value)); setSource(value);
        }} maxLength={MAX_SOURCE} rows={9}
          placeholder="Вставь текст или загрузи файл выше. Перед разбором можно исправить текст здесь." />
      </div>
      {willAnalyze && <div className="editor-hint"><Sparkles size={18} />
        <span>{hasHistory ? 'При изменении текста тест будет создан заново, а прошлые результаты по этой теме удалены.' : data.openAI ? 'Для разбора и составления теста текст будет отправлен в OpenAI.' : 'Локальный разбор выделит главное и составит тест с цитатами из текста.'}</span>
      </div>}
      <FormError text={error} />
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={() => show(null)} disabled={busy}>Отмена</button>
        <button className="button primary" type="submit" disabled={busy || reading}>
          {busy ? <Spinner /> : willAnalyze ? <Sparkles size={18} /> : <Check size={18} />}
          {busy ? (willAnalyze ? 'Разбираю конспект…' : 'Сохраняю…') : (willAnalyze ? 'Создать разбор и тест' : 'Сохранить')}
        </button>
      </div>
      </>}
    </form>
  </Dialog>;
}

function PasswordField({ label, value, set, create = false }: { label: string; value: string; set: (value: string) => void; create?: boolean }) {
  const [visible, reveal] = useState(false);
  return <label className="field">{label}<span className="password-wrap">
    <input type={visible ? 'text' : 'password'} autoComplete={create ? 'new-password' : 'current-password'}
      required maxLength={128} value={value} onChange={e => set(e.target.value)} placeholder={create ? 'Не меньше 6 символов' : 'Введи пароль'} />
    <button type="button" aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'} onClick={() => reveal(!visible)}>{visible ? <EyeOff /> : <Eye />}</button>
  </span></label>;
}

function Auth({ mode }: { mode: 'login' | 'signup' | 'password' }) {
  const { execute, data, busy, go, show, notify } = useStudy();
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [keep, setKeep] = useState(true);
  const register = mode === 'signup';
  const change = mode === 'password';
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      if (change) {
        await execute({ type: 'password', password, newPassword });
        show(null);
        notify('Пароль изменён');
      } else {
        const res = await execute(register ? { type: 'signup', name, password, keepExamples: keep, invite: String(new FormData(e.currentTarget).get('invite') ?? '') } : { type: 'login', name, password });
        go('notes', true);
        notify(register ? 'Профиль создан' : `С возвращением, ${res.workspace.profile.name}!`);
      }
    } catch (err) { setError(messageFor(err)); }
  }
  return <Dialog title={change ? 'Изменить пароль' : register ? 'Создать профиль' : 'Вход в профиль'}>
    <p className="dialog-intro">{change ? 'После смены пароля на других устройствах нужно будет войти заново.' : register ? 'Доступно до четырёх личных профилей. Твои записи из гостевого режима перенесутся в новый профиль.' : 'Введи имя и пароль, чтобы открыть личные конспекты и результаты тестов.'}</p>
    <form className="form" onSubmit={handleSubmit}>
      {!change && <label className="field">Имя профиля<input data-focus type="text" required minLength={2} maxLength={30} autoComplete="username" value={name} onChange={e => setName(e.target.value)} placeholder="Например, Саша" /></label>}
      <PasswordField label={change ? 'Текущий пароль' : 'Пароль'} value={password} set={setPassword} create={register} />
      {change && <PasswordField label="Новый пароль" value={newPassword} set={setNewPassword} create />}
      {register && data.inviteRequired && <label className="field">Код приглашения<input required type="password" autoComplete="off" name="invite" placeholder="Код вашей учебной группы" /></label>}
      {register && data.notes.some(n => n.engine === 'example') && <label className="check-field"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />Оставить учебные примеры</label>}
      {!register && !change && data.notes.some(n => n.engine !== 'example') && <p className="auth-caution">Гостевые записи не переносятся при входе. Чтобы сохранить их, создай новый профиль.</p>}
      <FormError text={error} />
      <button className="button primary" disabled={busy} type="submit">{busy && <Spinner />}{change ? 'Сохранить пароль' : register ? 'Создать профиль' : 'Войти'}</button>
      {!change && <div className="form-switch">{register ? 'Уже есть профиль?' : 'Пока нет профиля?'} <button type="button" disabled={busy} className="link-btn" onClick={() => show({ kind: register ? 'login' : 'signup' })}>{register ? 'Войти' : 'Создать профиль'}</button></div>}
    </form>
  </Dialog>;
}

function DeleteNote({ note }: { note: Note }) {
  const { execute, busy, show, go, notify } = useStudy();
  const [error, setError] = useState('');
  async function remove() {
    try {
      await execute({ type: 'delete', id: note.id });
      if (window.location.hash.endsWith(`/${note.id}`)) go('notes', true);
      show(null);
      notify('Конспект удалён');
    } catch (e) { setError(messageFor(e)); }
  }
  return <Dialog title="Удалить конспект?">
    <p className="dialog-intro">«{note.title}», тест и все его результаты будут удалены. Отменить это действие нельзя.</p>
    <FormError text={error} />
    <div className="form-actions">
      <button className="button secondary" disabled={busy} onClick={() => show(null)}>Отмена</button>
      <button className="button danger" disabled={busy} onClick={remove}>{busy ? <Spinner /> : <Trash2 size={17} />}Удалить</button>
    </div>
  </Dialog>;
}

function Info() {
  const { data, execute, busy, show } = useStudy();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  async function sync() {
    setError(''); setSuccess(false);
    try {
      const result = await execute({ type: 'sync' });
      if (result.workspace.github === 'synced') setSuccess(true);
      else setError('GitHub недоступен. Записи сохранены в базе сайта. Проверь настройки репозитория.');
    } catch (e) { setError(messageFor(e)); }
  }
  return <Dialog title="Разбор и хранение" className="info-dialog">
    <div className="info-entry"><Sparkles /><div><h3>{data.openAI ? 'Разбор с OpenAI' : 'Локальный разбор'}</h3>
      <p>{data.openAI ? 'Модель объясняет тему и составляет тест по твоему тексту. Цитаты проверяются по оригиналу. Если модель недоступна, используется локальный разбор.' : 'Сайт сам находит важные предложения, термины и даты и создаёт вопросы с пропусками. Внешняя нейросеть не используется.'}</p></div>
    </div>
    <div className="info-entry"><BookOpen /><div><h3>Откуда подсказки?</h3><p>После каждого ответа ты увидишь верный вариант и точную цитату из своего конспекта. Повторные попытки доступны в разделе «Прогресс».</p></div></div>
    <div className="info-entry"><LockKeyhole /><div><h3>{data.profile.guest ? 'Гостевой доступ' : 'Личная библиотека'}</h3>
      <p>{data.profile.guest ? 'Записи хранятся на сервере, а гостевой доступ действует в этом браузере 30 дней. Для постоянного доступа создай профиль с паролем.' : 'Конспекты и до 300 последних попыток хранятся в PostgreSQL отдельно для каждого профиля.'}</p></div></div>
    <div className="info-entry"><Cloud /><div><h3>GitHub</h3>
      <p>{data.github === 'disabled' ? 'Синхронизация выключена. Для подключения приватного репозитория администратору сайта нужно задать GITHUB_REPO и GITHUB_TOKEN на сервере.' : data.github === 'available' ? 'Зашифрованная синхронизация доступна после входа в профиль.' : data.github === 'synced' ? 'Библиотека синхронизирована с приватным репозиторием. Данные шифруются до отправки.' : 'Изменения сохранены локально и ожидают синхронизации с приватным репозиторием.'}</p></div>
    </div>
    <FormError text={error} />
    {data.profile.guest ? <button className="button primary" onClick={() => show({ kind: 'signup' })}>Создать профиль</button> : data.github !== 'disabled' &&
      <button className="button secondary" onClick={sync} disabled={busy}>{busy ? <Spinner /> : success ? <Check size={18} /> : <RefreshCw size={18} />}{success ? 'Синхронизировано' : 'Синхронизировать'}</button>}
  </Dialog>;
}

export function ActiveDialog({ panel }: { panel: Panel }) {
  if (panel.kind === 'editor') return <NoteEditor note={panel.note} part={panel.part} />;
  if (panel.kind === 'delete') return <DeleteNote note={panel.note} />;
  if (panel.kind === 'info') return <Info />;
  return <Auth mode={panel.kind} />;
}
