import { Component, computed, input, output, signal } from '@angular/core';
import { IconComponent } from './icon.component';

/** Drag-and-drop / click file picker with image preview. */
@Component({
  selector: 'app-dropzone',
  imports: [IconComponent],
  template: `
    <div class="dz" [class.over]="over()" (dragover)="$event.preventDefault(); over.set(true)" (dragleave)="over.set(false)" (drop)="drop($event)">
      <input type="file" [accept]="accept()" (change)="pick($event)" [attr.aria-label]="title()" />
      @if (preview(); as p) { <img [src]="p" alt="preview" /> }
      @else { <app-icon [name]="icon()" /> }
      @if (file(); as f) { <span class="file"><app-icon name="file" [size]="15" /> {{ f.name }}</span> }
      @else if (existing()) { <span class="file"><app-icon name="check" [size]="15" /> {{ existing() }}</span> }
      <div><strong>{{ title() }}</strong></div>
      <div style="font-size:12px">{{ hint() }}</div>
    </div>`
})
export class DropzoneComponent {
  accept = input('');
  title = input('Drop a file here or click to browse');
  hint = input('');
  icon = input('upload');
  existing = input<string | null>(null);
  picked = output<File | null>();
  over = signal(false);
  file = signal<File | null>(null);
  private url = signal<string | null>(null);
  preview = computed(() => this.url());

  pick(e: Event) { const i = e.target as HTMLInputElement; this.set(i.files?.[0] ?? null); }
  drop(e: DragEvent) {
    e.preventDefault(); this.over.set(false);
    const f = e.dataTransfer?.files?.[0] ?? null;
    if (f) this.set(f);
  }
  reset() { this.set(null); }
  private set(f: File | null) {
    const old = this.url(); if (old) URL.revokeObjectURL(old);
    this.file.set(f);
    this.url.set(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : null);
    this.picked.emit(f);
  }
}
