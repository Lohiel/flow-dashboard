import { useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { api } from '@/lib/api';
import type { ProjectLink } from '@/types';

interface Props {
  project: string;
  link?: ProjectLink;
  onSaved: () => void;
  onError: (message: string) => void;
}

export function ProjectResources({ project, link, onSaved, onError }: Props) {
  const [editing, setEditing] = useState(false);
  const [folder, setFolder] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFolder(link?.folder ?? '');
    setNote(link?.note ?? '');
  }, [link?.folder, link?.note, project]);

  const open = (kind: 'folder' | 'note' | 'editor'): void => {
    onError('');
    void api.openProjectResource(project, kind).catch((e: unknown) => onError(e instanceof Error ? e.message : String(e)));
  };

  const save = (): void => {
    setBusy(true);
    onError('');
    void api.saveProjectLink(project, folder.trim() || null, note.trim() || null)
      .then(() => { setEditing(false); onSaved(); })
      .catch((e: unknown) => onError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return <div className="mt-2 flex flex-wrap items-center gap-2 text-[length:var(--text-xs)]">
    {link?.folder && <>
      <Button variant="ghost" size="sm" onClick={() => open('folder')}>Abrir pasta</Button>
      <Button variant="ghost" size="sm" onClick={() => open('editor')}>Abrir no editor</Button>
    </>}
    {link?.note && <Button variant="ghost" size="sm" onClick={() => open('note')}>Abrir nota</Button>}
    <Button variant="ghost" size="sm" onClick={() => setEditing((value) => !value)} aria-expanded={editing}>
      {editing ? 'Fechar arquivos' : link ? 'Editar arquivos' : 'Vincular arquivos'}
    </Button>
    {editing && <div className="w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-secondary))] p-3">
      <p className="mb-2 text-[length:var(--text-sm)]">Arquivos de {project}</p>
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">Pasta do projeto
          <input type="text" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="/home/usuario/projetos/meu-projeto" className="rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-2 py-1.5 text-[length:var(--text-sm)]" />
        </label>
        <label className="flex flex-col gap-1">Nota do Obsidian ou outro arquivo
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="/home/usuario/Obsidian/projeto.md" className="rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-2 py-1.5 text-[length:var(--text-sm)]" />
        </label>
        <p className="text-[rgb(var(--color-fg-secondary))]">Use caminhos completos. A pasta abre no VS Code quando disponível; a nota abre no aplicativo padrão.</p>
        <Button size="sm" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar arquivos'}</Button>
      </div>
    </div>}
  </div>;
}
