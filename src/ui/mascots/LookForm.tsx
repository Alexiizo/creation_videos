// The mascot's look: every parameter the engine draws from, grouped as Alexis thinks of them (head, face, hair, outfit).

import type { ReactNode } from 'react';
import {
  Accessory,
  EarStyle,
  EyeStyle,
  HairStyle,
  HeadShape,
  type MascotLook,
  NoseStyle,
  OutfitKind,
  Species,
} from '../../shared/schemas/mascot';
import { ChoiceField, ColorField, RangeField } from '../components/fields';
import {
  ACCESSORY_LABELS,
  EAR_LABELS,
  EYE_LABELS,
  HAIR_LABELS,
  HEAD_LABELS,
  NOSE_LABELS,
  OUTFIT_LABELS,
  SPECIES_LABELS,
} from './labels';

const percent = (value: number) => `${Math.round(value * 100)} %`;
const pixels = (value: number) => `${value.toFixed(1).replace('.', ',')} px`;

/** The engine's ranges (src/shared/schemas/mascot.ts). */
const RANGE = {
  headWidth: { min: 0.8, max: 1.25, step: 0.01 },
  headHeight: { min: 0.85, max: 1.25, step: 0.01 },
  eyeSize: { min: 0.7, max: 1.4, step: 0.01 },
  eyeSpacing: { min: 0.8, max: 1.25, step: 0.01 },
  brows: { min: 0.5, max: 1.8, step: 0.05 },
  outline: { min: 0, max: 14, step: 0.5 },
  blush: { min: 0, max: 1, step: 0.05 },
} as const;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-extrabold">{title}</legend>
      {children}
    </fieldset>
  );
}

export function LookForm({ look, onChange }: { look: MascotLook; onChange: (look: MascotLook) => void }) {
  const set = (change: Partial<MascotLook>) => onChange({ ...look, ...change });
  const toggleAccessory = (item: Accessory, on: boolean) =>
    set({ accessories: on ? [...look.accessories, item] : look.accessories.filter((a) => a !== item) });

  return (
    <div className="flex flex-col gap-6">
      <Group title="Tête">
        <ChoiceField
          label="Espèce"
          value={look.species}
          options={Species.options}
          labels={SPECIES_LABELS}
          onChange={(species) => species && set({ species })}
        />
        <ColorField label="Peau" value={look.skin} onChange={(skin) => set({ skin })} />
        <ChoiceField
          label="Forme"
          value={look.headShape}
          options={HeadShape.options}
          labels={HEAD_LABELS}
          onChange={(headShape) => headShape && set({ headShape })}
        />
        <ChoiceField
          label="Oreilles"
          value={look.ears}
          options={EarStyle.options}
          labels={EAR_LABELS}
          onChange={(ears) => ears && set({ ears })}
        />
        <RangeField
          label="Largeur"
          {...RANGE.headWidth}
          value={look.headWidth}
          format={percent}
          onChange={(headWidth) => set({ headWidth })}
        />
        <RangeField
          label="Hauteur"
          {...RANGE.headHeight}
          value={look.headHeight}
          format={percent}
          onChange={(headHeight) => set({ headHeight })}
        />
      </Group>
      <Group title="Visage">
        <ChoiceField
          label="Yeux"
          value={look.eyes.style}
          options={EyeStyle.options}
          labels={EYE_LABELS}
          onChange={(style) => style && set({ eyes: { ...look.eyes, style } })}
        />
        <ColorField label="Iris" value={look.eyes.iris} onChange={(iris) => set({ eyes: { ...look.eyes, iris } })} />
        <RangeField
          label="Taille des yeux"
          {...RANGE.eyeSize}
          value={look.eyes.size}
          format={percent}
          onChange={(size) => set({ eyes: { ...look.eyes, size } })}
        />
        <RangeField
          label="Écart des yeux"
          {...RANGE.eyeSpacing}
          value={look.eyes.spacing}
          format={percent}
          onChange={(spacing) => set({ eyes: { ...look.eyes, spacing } })}
        />
        <RangeField
          label="Épaisseur des sourcils"
          {...RANGE.brows}
          value={look.brows.thickness}
          format={percent}
          onChange={(thickness) => set({ brows: { ...look.brows, thickness } })}
        />
        <ColorField
          label="Sourcils"
          value={look.brows.color}
          onChange={(color) => set({ brows: { ...look.brows, color } })}
        />
        <ChoiceField
          label="Nez"
          value={look.nose}
          options={NoseStyle.options}
          labels={NOSE_LABELS}
          onChange={(nose) => nose && set({ nose })}
        />
        <RangeField
          label="Joues roses"
          {...RANGE.blush}
          value={look.blush}
          format={percent}
          onChange={(blush) => set({ blush })}
        />
      </Group>
      <Group title="Cheveux et tenue">
        <ChoiceField
          label="Coiffure"
          value={look.hair.style}
          options={HairStyle.options}
          labels={HAIR_LABELS}
          onChange={(style) => style && set({ hair: { ...look.hair, style } })}
        />
        <ColorField
          label="Cheveux"
          value={look.hair.color}
          onChange={(color) => set({ hair: { ...look.hair, color } })}
        />
        <ChoiceField
          label="Tenue"
          value={look.outfit.kind}
          options={OutfitKind.options}
          labels={OUTFIT_LABELS}
          onChange={(kind) => kind && set({ outfit: { ...look.outfit, kind } })}
        />
        <ColorField
          label="Couleur de la tenue"
          value={look.outfit.color}
          onChange={(color) => set({ outfit: { ...look.outfit, color } })}
        />
        <ColorField
          label="Détails de la tenue"
          value={look.outfit.accent}
          onChange={(accent) => set({ outfit: { ...look.outfit, accent } })}
        />
        <ColorField
          label="Couleur des accessoires"
          value={look.accessoryColor}
          onChange={(accessoryColor) => set({ accessoryColor })}
        />
      </Group>
      <fieldset>
        <legend className="mb-2 text-sm font-extrabold">Accessoires</legend>
        <div className="flex flex-wrap gap-2">
          {Accessory.options.map((item) => {
            const on = look.accessories.includes(item);
            return (
              <label
                key={item}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line-strong text-ink-soft hover:bg-paper'
                }`}
              >
                <input
                  type="checkbox"
                  className="accent-brand-500"
                  checked={on}
                  onChange={(e) => toggleAccessory(item, e.target.checked)}
                />
                {ACCESSORY_LABELS[item]}
              </label>
            );
          })}
        </div>
      </fieldset>
      <Group title="Trait">
        <RangeField
          label="Épaisseur du contour"
          {...RANGE.outline}
          value={look.outline.width}
          format={pixels}
          onChange={(width) => set({ outline: { ...look.outline, width } })}
        />
        <ColorField
          label="Couleur du contour"
          value={look.outline.color}
          onChange={(color) => set({ outline: { ...look.outline, color } })}
        />
      </Group>
    </div>
  );
}
