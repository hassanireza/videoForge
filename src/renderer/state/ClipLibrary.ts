import { Store } from "./Store";
import type { MediaProbe } from "../../shared/types";
import { probeFile } from "../engine/probe";

export interface ClipEntry {
  id: string;
  file: File;
  /** Object URL for the thumbnail; revoked when the clip is removed. */
  url: string;
  probe: MediaProbe | null;
  probing: boolean;
  probeFailed: boolean;
}

interface ClipLibraryState {
  clips: ClipEntry[];
  selected: Set<string>;
}

let seq = 0;
const newId = () => `c${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Single owner of imported clips and the current selection. */
class ClipLibraryStore extends Store<ClipLibraryState> {
  constructor() {
    super({ clips: [], selected: new Set() });
  }

  async addFiles(files: File[]): Promise<void> {
    const known = new Set(this.state.clips.map((c) => `${c.file.name}|${c.file.size}|${c.file.lastModified}`));
    const fresh = files.filter((f) => !known.has(`${f.name}|${f.size}|${f.lastModified}`));
    if (fresh.length === 0) return;
    const entries: ClipEntry[] = fresh.map((file) => ({
      id: newId(),
      file,
      url: URL.createObjectURL(file),
      probe: null,
      probing: true,
      probeFailed: false,
    }));
    this.setState((s) => ({
      clips: [...s.clips, ...entries],
      selected: new Set([...s.selected, ...entries.map((e) => e.id)]),
    }));
    // Probe one at a time: parsing is cheap but this keeps memory flat for big batches.
    for (const e of entries) {
      let probe: MediaProbe | null = null;
      try {
        probe = await probeFile(e.file);
      } catch {
        probe = null;
      }
      this.setState((s) => ({
        ...s,
        clips: s.clips.map((c) => (c.id === e.id ? { ...c, probe, probing: false, probeFailed: !probe } : c)),
      }));
    }
  }

  remove(id: string): void {
    const clip = this.state.clips.find((c) => c.id === id);
    if (clip) URL.revokeObjectURL(clip.url);
    this.setState((s) => {
      const selected = new Set(s.selected);
      selected.delete(id);
      return { clips: s.clips.filter((c) => c.id !== id), selected };
    });
  }

  toggleSelected(id: string): void {
    this.setState((s) => {
      const selected = new Set(s.selected);
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      return { ...s, selected };
    });
  }

  selectAll(): void {
    this.setState((s) => ({ ...s, selected: new Set(s.clips.map((c) => c.id)) }));
  }

  clearSelection(): void {
    this.setState((s) => ({ ...s, selected: new Set() }));
  }

  get selectedClips(): ClipEntry[] {
    return this.state.clips.filter((c) => this.state.selected.has(c.id));
  }
}

export const clipLibrary = new ClipLibraryStore();
