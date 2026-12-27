import type { Portrait } from './portrait';
import * as THREE from 'three';
import {
  CoatPattern,
  FaceMarking,
  HairCardTextures,
  PBRTextureSet,
  createArmorTextures,
  createDragonScaleTextures,
  createEyeTexture,
  createFurShellAlphaTexture,
  createFurTextures,
  createHairCardTextures,
  createHumanFaceTextures,
  createWingMembraneTextures,
} from './textures';
import {
  DEFAULT_FACE_MORPHS,
  FaceMorphs,
  FurShellPack,
  HairRibbonSpec,
  applySkinSSS,
  applyWingTranslucency,
  buildAfroHairCrown,
  buildAnatomicalHand,
  buildBladeSpine,
  buildBraidedLocsHair,
  buildHairCardGroup,
  buildHairStrandCluster,
  buildRingedHorn,
  buildSculptedEar,
  buildSculptedLoft,
  buildSubdividedWingMembrane,
  buildTalonClaw,
  createBoneTree,
  createSculptedBeastHead,
  createSculptedDragonHead,
  createSculptedHumanEar,
  createSculptedHumanHead,
  createShellFurForSkinned,
  createStaticShellFur,
  makeSkinnedLimb,
} from './sculpt';

export type SpeciesId = 'human' | 'cat' | 'dog' | 'dragon';
export type MaterialFinish = 'matte' | 'satin' | 'metallic';

export interface AppearanceConfig {
  portrait?: Portrait;
  glasses: number;
  spots: [number, number, number][];
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  eyeColor: string;
  eyeColorR: string;
  heterochromia: boolean;
  glowColor: string;
  glowIntensity: number;
  pattern: CoatPattern;
  faceMarking: FaceMarking;
  finish: MaterialFinish;
  styleVariant: number;
  secondaryVariant: number;
  gearVariant: number;
  scale: number;
  build: number;
  shoulderWidth: number;
  featureScale: number;
  blush: number;
  freckles: number;
  stubble: number;
  faceMorphs: FaceMorphs;
}

export interface AnimDef {
  id: string;
  label: string;
}

export interface PresetDef {
  name: string;
  config: AppearanceConfig;
}

export interface SpeciesMeta {
  id: SpeciesId;
  label: string;
  subtitle: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  shadowSize: number;
  primaryLabel: string;
  secondaryLabel: string;
  accentLabel: string;
  eyeLabel: string;
  glowLabel: string;
  featureLabel: string;
  variantLabel: string;
  variants: string[];
  secondaryVariantLabel: string;
  secondaryVariants: string[];
  gearLabel: string;
  gears: string[];
  morphLabels: { key: keyof FaceMorphs; label: string }[];
  patterns: { id: CoatPattern; label: string }[];
  animations: AnimDef[];
  presets: PresetDef[];
}

function makePreset(
  partial: Partial<AppearanceConfig> &
    Pick<AppearanceConfig, 'primaryColor' | 'secondaryColor' | 'accentColor' | 'eyeColor'>
): AppearanceConfig {
  return {
    eyeColorR: partial.eyeColorR ?? partial.eyeColor,
    heterochromia: false,
    glasses: 0,
    spots: [],
    glowColor: '#ff7a18',
    glowIntensity: 0.65,
    pattern: 'solid',
    faceMarking: 'none',
    finish: 'satin',
    styleVariant: 0,
    secondaryVariant: 0,
    gearVariant: 0,
    scale: 1,
    build: 1,
    shoulderWidth: 1,
    featureScale: 1,
    blush: 0.35,
    freckles: 0.12,
    stubble: 0.22,
    ...partial,
    // After the spread, so a partial morph set still inherits the defaults.
    faceMorphs: { ...DEFAULT_FACE_MORPHS, ...(partial.faceMorphs ?? {}) },
  };
}

export const SPECIES_META: Record<SpeciesId, SpeciesMeta> = {
  human: {
    id: 'human',
    label: 'Человек',
    subtitle: '24 кости · SSS-кожа, волосы-карты и мимика',
    cameraPos: [1.35, 1.48, 2.05],
    cameraTarget: [0, 1.06, 0.02],
    shadowSize: 1.1,
    primaryLabel: 'Тон кожи',
    secondaryLabel: 'Одежда / Броня',
    accentLabel: 'Волосы и брови',
    eyeLabel: 'Глаза',
    glowLabel: 'Руны / Акцент',
    featureLabel: 'Длина ног',
    variantLabel: 'Причёска',
    variants: ['Андеркат', 'Длинные пряди', 'Высокий хвост', 'Короткая классика', 'Афро / Кудри', 'Дреды / Косы', 'Викинг', 'Боковой пробор'],
    secondaryVariantLabel: 'Борода',
    secondaryVariants: ['Без бороды', 'Короткая борода', 'Полная борода', 'Эспаньолка', 'Контурная', 'Короткая густая'],
    gearLabel: 'Стиль одежды',
    gears: ['Современный', 'Следопыт', 'Рыцарские латы', 'Боевой маг', 'Рубашка бордо', 'Рубашка песочная'],
    morphLabels: [
      { key: 'eyeSpacing', label: 'Расстояние между глазами' },
      { key: 'eyeWidth', label: 'Ширина глаз' },
      { key: 'eyeDepth', label: 'Глубина глазниц' },
      { key: 'lidFold', label: 'Складка века' },
      { key: 'browHeight', label: 'Высота бровей' },
      { key: 'faceLength', label: 'Высота лица' },
      { key: 'templeWidth', label: 'Ширина висков' },
      { key: 'jawAngle', label: 'Угол челюсти' },
      { key: 'chinWidth', label: 'Ширина подбородка' },
      { key: 'chinDepth', label: 'Выступ подбородка' },
      { key: 'cheekVolume', label: 'Объём щёк' },
      { key: 'noseTip', label: 'Выступ кончика носа' },
      { key: 'noseCurve', label: 'Профиль спинки носа' },
      { key: 'mouthHeight', label: 'Высота рта' },
      { key: 'lipDepth', label: 'Выступ губ' },
      { key: 'earSize', label: 'Размер ушей' },
      { key: 'earAngle', label: 'Оттопыренность ушей' },
      { key: 'gazeX', label: 'Взгляд по горизонтали' },
      { key: 'gazeY', label: 'Взгляд по вертикали' },
      { key: 'faceWidth', label: 'Ширина лица' },
      { key: 'jawWidth', label: 'Ширина челюсти' },
      { key: 'chinLength', label: 'Подбородок' },
      { key: 'cheekbones', label: 'Скулы' },
      { key: 'browRidge', label: 'Надбровные дуги' },
      { key: 'eyeSlant', label: 'Разрез / Эпикантус' },
      { key: 'eyeSize', label: 'Раскрытие глаз' },
      { key: 'noseSize', label: 'Длина носа' },
      { key: 'noseWidth', label: 'Ширина носа' },
      { key: 'noseBridge', label: 'Переносица' },
      { key: 'mouthCurve', label: 'Уголки рта' },
      { key: 'lipWidth', label: 'Ширина губ' },
      { key: 'lipFullness', label: 'Полнота губ' },
    ],
    patterns: [
      { id: 'solid', label: 'Ткань / Кожа' },
      { id: 'obsidian', label: 'Кованая сталь' },
    ],
    animations: [
      { id: 'idle', label: 'Покой' },
      { id: 'combat', label: 'Боевая стойка' },
      { id: 'walk', label: 'Ходьба' },
      { id: 'run', label: 'Спринт' },
      { id: 'jump', label: 'Прыжок' },
      { id: 'salute', label: 'Портретная поза' },
    ],
    presets: [
      {
        name: 'Европеец (Классик)',
        config: makePreset({
          primaryColor: '#d9a487',
          secondaryColor: '#242933',
          accentColor: '#3a271c',
          eyeColor: '#4c86a8',
          glowColor: '#d89b48',
          pattern: 'solid',
          faceMarking: 'none',
          finish: 'matte',
          styleVariant: 0,
          secondaryVariant: 0,
          gearVariant: 0,
          build: 1.0,
          shoulderWidth: 1.02,
          blush: 0.40,
          freckles: 0.16,
          stubble: 0.30,
          faceMorphs: {
            ...DEFAULT_FACE_MORPHS,
            faceWidth: -0.05,
            jawWidth: 0.15,
            cheekbones: 0.22,
            browRidge: 0.22,
            eyeSlant: -0.05,
            eyeSize: 0.14,
            noseSize: 0.12,
            noseWidth: -0.26,
            noseBridge: 0.38,
            lipWidth: -0.08,
            lipFullness: -0.04,
            chinLength: 0.12,
          },
        }),
      },
      {
        name: 'Восточноазиатский',
        config: makePreset({
          primaryColor: '#e2b997',
          secondaryColor: '#1f2530',
          accentColor: '#141316',
          eyeColor: '#2b1e16',
          glowColor: '#d89b48',
          pattern: 'solid',
          faceMarking: 'none',
          finish: 'matte',
          styleVariant: 1,
          secondaryVariant: 0,
          gearVariant: 0,
          build: 0.96,
          shoulderWidth: 0.98,
          blush: 0.34,
          freckles: 0.04,
          stubble: 0.05,
          faceMorphs: {
            ...DEFAULT_FACE_MORPHS,
            faceWidth: 0.24,
            jawWidth: -0.08,
            cheekbones: 0.72,
            browRidge: -0.45,
            eyeSlant: 0.80,
            eyeSize: -0.36,
            noseSize: -0.22,
            noseWidth: 0.24,
            noseBridge: -0.62,
            lipWidth: 0.06,
            lipFullness: 0.22,
            chinLength: -0.14,
          },
        }),
      },
      {
        name: 'Африканский',
        config: makePreset({
          primaryColor: '#5a3726',
          secondaryColor: '#21252d',
          accentColor: '#121012',
          eyeColor: '#2b1b12',
          glowColor: '#d89b48',
          pattern: 'solid',
          faceMarking: 'none',
          finish: 'matte',
          styleVariant: 4,
          secondaryVariant: 0,
          gearVariant: 0,
          build: 1.06,
          shoulderWidth: 1.08,
          blush: 0.20,
          freckles: 0.0,
          stubble: 0.18,
          faceMorphs: {
            ...DEFAULT_FACE_MORPHS,
            faceWidth: 0.14,
            jawWidth: 0.36,
            cheekbones: 0.56,
            browRidge: 0.24,
            eyeSlant: 0.04,
            eyeSize: 0.22,
            noseSize: -0.14,
            noseWidth: 0.88,
            noseBridge: -0.52,
            lipWidth: 0.54,
            lipFullness: 0.90,
            chinLength: 0.06,
          },
        }),
      },
      {
        name: 'Скандинав (Челюсть)',
        config: makePreset({
          primaryColor: '#ecd0bd',
          secondaryColor: '#2d3540',
          accentColor: '#a68860',
          eyeColor: '#6aaed6',
          glowColor: '#3688ff',
          pattern: 'solid',
          faceMarking: 'none',
          finish: 'matte',
          styleVariant: 3,
          secondaryVariant: 0,
          gearVariant: 0,
          build: 1.12,
          shoulderWidth: 1.12,
          blush: 0.36,
          freckles: 0.14,
          stubble: 0.45,
          faceMorphs: {
            ...DEFAULT_FACE_MORPHS,
            faceWidth: 0.20,
            jawWidth: 0.92,
            cheekbones: 0.46,
            browRidge: 0.78,
            eyeSlant: -0.18,
            eyeSize: -0.12,
            noseSize: 0.24,
            noseWidth: -0.48,
            noseBridge: 0.68,
            lipWidth: 0.08,
            lipFullness: -0.46,
            chinLength: 0.52,
          },
        }),
      },
      {
        name: 'Средиземноморский',
        config: makePreset({
          primaryColor: '#c68f6c',
          secondaryColor: '#23282f',
          accentColor: '#201815',
          eyeColor: '#6e4c2a',
          glowColor: '#d89b48',
          pattern: 'solid',
          faceMarking: 'none',
          finish: 'matte',
          styleVariant: 0,
          secondaryVariant: 1,
          gearVariant: 0,
          build: 1.02,
          shoulderWidth: 1.04,
          blush: 0.32,
          freckles: 0.08,
          stubble: 0.55,
          faceMorphs: {
            ...DEFAULT_FACE_MORPHS,
            faceWidth: -0.12,
            jawWidth: 0.26,
            cheekbones: 0.34,
            browRidge: 0.44,
            eyeSlant: -0.08,
            eyeSize: 0.26,
            noseSize: 0.46,
            noseWidth: -0.28,
            noseBridge: 0.82,
            lipWidth: 0.14,
            lipFullness: 0.38,
            chinLength: 0.18,
          },
        }),
      },
      {
        name: 'Африканец (Дреды)',
        config: makePreset({
          primaryColor: '#6e432d',
          secondaryColor: '#262d2a',
          accentColor: '#151316',
          eyeColor: '#2e1c12',
          glowColor: '#d89b48',
          pattern: 'solid',
          faceMarking: 'none',
          finish: 'matte',
          styleVariant: 5,
          secondaryVariant: 1,
          gearVariant: 1,
          build: 1.08,
          shoulderWidth: 1.10,
          blush: 0.22,
          freckles: 0.0,
          stubble: 0.40,
          faceMorphs: {
            ...DEFAULT_FACE_MORPHS,
            faceWidth: 0.16,
            jawWidth: 0.58,
            cheekbones: 0.48,
            browRidge: 0.36,
            eyeSlant: 0.02,
            eyeSize: 0.16,
            noseSize: -0.06,
            noseWidth: 0.76,
            noseBridge: -0.42,
            lipWidth: 0.44,
            lipFullness: 0.82,
            chinLength: 0.20,
          },
        }),
      },
    ],
  },

  dragon: {
    id: 'dragon',
    label: 'Дракон',
    subtitle: '44 кости · 3D-остеодермы и полупрозрачные крылья',
    cameraPos: [4.2, 2.45, 4.8],
    cameraTarget: [0, 1.38, 0.32],
    shadowSize: 3.9,
    primaryLabel: 'Чешуя',
    secondaryLabel: 'Перепонки и брюхо',
    accentLabel: 'Рога и когти',
    eyeLabel: 'Глаза',
    glowLabel: 'Пламя и жилы',
    featureLabel: 'Размах крыльев',
    variantLabel: 'Рога',
    variants: ['Древние витые', 'Императорская корона', 'Боевые рога', 'Костяной гребень'],
    secondaryVariantLabel: 'Хвост',
    secondaryVariants: ['Костяная лопасть', 'Шипастая булава', 'Лезвие-коса', 'Двойной гребень'],
    gearLabel: 'Доспех дракона',
    gears: ['Дикий древний', 'Кованая броня', 'Шипы крыльев', 'Владыка лавы'],
    morphLabels: [
      { key: 'jawWidth', label: 'Массивность челюсти' },
      { key: 'noseSize', label: 'Длина пасти' },
      { key: 'browRidge', label: 'Размер рогов' },
      { key: 'cheekbones', label: 'Шипы гребня' },
    ],
    patterns: [
      { id: 'scales', label: 'Бронечешуя' },
      { id: 'obsidian', label: 'Обсидиан' },
      { id: 'magma', label: 'Лавовые жилы' },
    ],
    animations: [
      { id: 'idle', label: 'Угроза (покой)' },
      { id: 'roar', label: 'Рёв и пламя' },
      { id: 'fly', label: 'Полёт' },
      { id: 'walk', label: 'Тяжёлая поступь' },
      { id: 'glide', label: 'Парение' },
    ],
    presets: [
      {
        name: 'Вулканический владыка',
        config: makePreset({
          primaryColor: '#1d1e24',
          secondaryColor: '#6b2219',
          accentColor: '#363338',
          eyeColor: '#ff9a1f',
          glowColor: '#ff4e00',
          glowIntensity: 1.2,
          pattern: 'magma',
          finish: 'metallic',
          styleVariant: 0,
          secondaryVariant: 1,
          gearVariant: 3,
          build: 1.06,
          shoulderWidth: 1.1,
          featureScale: 1.08,
        }),
      },
      {
        name: 'Алый древний виверн',
        config: makePreset({
          primaryColor: '#781d1a',
          secondaryColor: '#ba4c24',
          accentColor: '#cbb899',
          eyeColor: '#ffb324',
          glowColor: '#ff6614',
          glowIntensity: 0.9,
          pattern: 'scales',
          finish: 'satin',
          styleVariant: 0,
          secondaryVariant: 0,
          gearVariant: 0,
          build: 1.02,
          featureScale: 1.05,
        }),
      },
      {
        name: 'Бронированный шторм',
        config: makePreset({
          primaryColor: '#2e4459',
          secondaryColor: '#6492b5',
          accentColor: '#d0dde8',
          eyeColor: '#4ce8ff',
          glowColor: '#38c8ff',
          glowIntensity: 1.0,
          pattern: 'obsidian',
          finish: 'metallic',
          styleVariant: 1,
          secondaryVariant: 2,
          gearVariant: 1,
          build: 1.06,
          featureScale: 1.1,
        }),
      },
      {
        name: 'Изумрудный титан',
        config: makePreset({
          primaryColor: '#1f4f3a',
          secondaryColor: '#7a6c3c',
          accentColor: '#d9caa2',
          eyeColor: '#a8ff3b',
          glowColor: '#48ff70',
          glowIntensity: 0.85,
          pattern: 'scales',
          finish: 'satin',
          styleVariant: 2,
          secondaryVariant: 3,
          gearVariant: 2,
          build: 1.08,
          featureScale: 1.06,
        }),
      },
      {
        name: 'Золотой император',
        config: makePreset({
          primaryColor: '#9c7834',
          secondaryColor: '#66261d',
          accentColor: '#efe1ba',
          eyeColor: '#ff5024',
          glowColor: '#ffc838',
          glowIntensity: 1.0,
          pattern: 'obsidian',
          finish: 'metallic',
          styleVariant: 1,
          secondaryVariant: 2,
          gearVariant: 1,
          build: 1.04,
          featureScale: 1.12,
        }),
      },
    ],
  },

  cat: {
    id: 'cat',
    label: 'Кошка',
    subtitle: '28 костей · Многослойный объёмный 3D-мех',
    cameraPos: [1.0, 0.56, 1.2],
    cameraTarget: [0, 0.34, 0.08],
    shadowSize: 0.94,
    primaryLabel: 'Основной мех',
    secondaryLabel: 'Узор / грудка',
    accentLabel: 'Нос и амулет',
    eyeLabel: 'Глаза',
    glowLabel: 'Свечение камня',
    featureLabel: 'Длина хвоста',
    variantLabel: 'Форма ушей',
    variants: ['Классические', 'Рысьи кисти', 'Вислоухая', 'Каракал'],
    secondaryVariantLabel: 'Шерсть и грива',
    secondaryVariants: ['Гладкая', 'Пушистый воротник', 'Рысьи бакенбарды', 'Королевская грива'],
    gearLabel: 'Аксессуар',
    gears: ['Без аксессуара', 'Амулет с камнем', 'Шейный шарф', 'Лёгкий наплечник'],
    morphLabels: [
      { key: 'noseSize', label: 'Длина морды' },
      { key: 'cheekbones', label: 'Ширина щёк' },
      { key: 'browRidge', label: 'Размер ушей' },
    ],
    patterns: [
      { id: 'tabby', label: 'Табби' },
      { id: 'spotted', label: 'Бенгал' },
      { id: 'tuxedo', label: 'Смокинг' },
      { id: 'siamese', label: 'Сиамская' },
      { id: 'solid', label: 'Однотонная' },
    ],
    animations: [
      { id: 'idle', label: 'Покой' },
      { id: 'prowl', label: 'Крадётся' },
      { id: 'walk', label: 'Грациозный шаг' },
      { id: 'run', label: 'Рывок' },
      { id: 'stretch', label: 'Потягивание' },
    ],
    presets: [
      {
        name: 'Снежный барс',
        config: makePreset({
          primaryColor: '#c8ccd2',
          secondaryColor: '#30343d',
          accentColor: '#8d7270',
          eyeColor: '#5ec8d9',
          glowColor: '#48e5ff',
          pattern: 'spotted',
          finish: 'matte',
          styleVariant: 1,
          secondaryVariant: 3,
          gearVariant: 0,
          build: 1.08,
          featureScale: 1.18,
        }),
      },
      {
        name: 'Дикий бенгал',
        config: makePreset({
          primaryColor: '#cc9758',
          secondaryColor: '#362012',
          accentColor: '#9c5f54',
          eyeColor: '#8fc22b',
          pattern: 'spotted',
          finish: 'matte',
          styleVariant: 0,
          secondaryVariant: 0,
          gearVariant: 0,
          build: 0.98,
          featureScale: 1.1,
        }),
      },
      {
        name: 'Каракал пустыни',
        config: makePreset({
          primaryColor: '#ba8356',
          secondaryColor: '#261e1a',
          accentColor: '#382a26',
          eyeColor: '#e0a928',
          pattern: 'solid',
          finish: 'matte',
          styleVariant: 3,
          secondaryVariant: 2,
          gearVariant: 0,
          build: 1.0,
          featureScale: 0.92,
        }),
      },
      {
        name: 'Чёрная пантера',
        config: makePreset({
          primaryColor: '#1f2128',
          secondaryColor: '#2d303b',
          accentColor: '#2d282b',
          eyeColor: '#f2b71d',
          eyeColorR: '#42e09b',
          heterochromia: true,
          glowColor: '#ffaa1d',
          pattern: 'solid',
          finish: 'satin',
          styleVariant: 0,
          secondaryVariant: 1,
          gearVariant: 1,
          build: 1.05,
          featureScale: 1.12,
        }),
      },
      {
        name: 'Рыжий мейн-кун',
        config: makePreset({
          primaryColor: '#c97438',
          secondaryColor: '#6b3012',
          accentColor: '#d9887e',
          eyeColor: '#d99a1e',
          pattern: 'tabby',
          finish: 'matte',
          styleVariant: 1,
          secondaryVariant: 3,
          gearVariant: 0,
          scale: 1.08,
          build: 1.12,
          featureScale: 1.15,
        }),
      },
    ],
  },

  dog: {
    id: 'dog',
    label: 'Собака',
    subtitle: '27 костей · Объёмный волчий мех и анатомия',
    cameraPos: [1.52, 0.94, 1.82],
    cameraTarget: [0, 0.54, 0.12],
    shadowSize: 1.4,
    primaryLabel: 'Основной мех',
    secondaryLabel: 'Подпал / чепрак',
    accentLabel: 'Снаряжение',
    eyeLabel: 'Глаза',
    glowLabel: 'Медальон / руна',
    featureLabel: 'Длина хвоста',
    variantLabel: 'Уши',
    variants: ['Волчьи стоячие', 'Висячие', 'Полустоячие', 'Высокие острые'],
    secondaryVariantLabel: 'Шерсть',
    secondaryVariants: ['Гладкая', 'Волчий воротник', 'Густая грива', 'Поджарая'],
    gearLabel: 'Экипировка',
    gears: ['Без снаряжения', 'Кожаный ошейник', 'Шипованный ошейник', 'Боевая сбруя'],
    morphLabels: [
      { key: 'noseSize', label: 'Длина морды' },
      { key: 'cheekbones', label: 'Ширина скул' },
      { key: 'browRidge', label: 'Размер ушей' },
    ],
    patterns: [
      { id: 'wolf', label: 'Волчий' },
      { id: 'shepherd', label: 'Чепрачный' },
      { id: 'husky', label: 'Хаски' },
      { id: 'spotted', label: 'Пятнистый' },
      { id: 'brindle', label: 'Тигровый' },
      { id: 'solid', label: 'Однотонный' },
    ],
    animations: [
      { id: 'idle', label: 'Покой' },
      { id: 'trot', label: 'Рысь' },
      { id: 'gallop', label: 'Галоп' },
      { id: 'sit', label: 'Сидеть' },
      { id: 'bark', label: 'Голос / Лай' },
    ],
    presets: [
      {
        name: 'Северный волк',
        config: makePreset({
          primaryColor: '#565c66',
          secondaryColor: '#cfd4dc',
          accentColor: '#40261b',
          eyeColor: '#e8a828',
          glowColor: '#48c8ff',
          pattern: 'wolf',
          finish: 'matte',
          styleVariant: 0,
          secondaryVariant: 2,
          gearVariant: 0,
          scale: 1.06,
          build: 1.1,
          featureScale: 1.1,
          faceMorphs: { ...DEFAULT_FACE_MORPHS, noseSize: 0.42, cheekbones: 0.42, browRidge: 0.14 },
        }),
      },
      {
        name: 'Немецкая овчарка',
        config: makePreset({
          primaryColor: '#b87c42',
          secondaryColor: '#1f1b19',
          accentColor: '#75251f',
          eyeColor: '#694020',
          pattern: 'shepherd',
          finish: 'matte',
          styleVariant: 3,
          secondaryVariant: 1,
          gearVariant: 1,
          build: 1.04,
          faceMorphs: { ...DEFAULT_FACE_MORPHS, noseSize: 0.35, cheekbones: 0.1, browRidge: 0.2 },
        }),
      },
      {
        name: 'Сибирский хаски',
        config: makePreset({
          primaryColor: '#4d5663',
          secondaryColor: '#ebedf2',
          accentColor: '#255c8f',
          eyeColor: '#4cc4ff',
          eyeColorR: '#a86b32',
          heterochromia: true,
          pattern: 'husky',
          finish: 'matte',
          styleVariant: 0,
          secondaryVariant: 2,
          gearVariant: 1,
          build: 1.06,
        }),
      },
      {
        name: 'Доберман',
        config: makePreset({
          primaryColor: '#1d1e22',
          secondaryColor: '#9c5a2d',
          accentColor: '#24262e',
          eyeColor: '#8c5324',
          pattern: 'tuxedo',
          finish: 'satin',
          styleVariant: 3,
          secondaryVariant: 3,
          gearVariant: 2,
          build: 0.96,
          featureScale: 0.55,
          faceMorphs: { ...DEFAULT_FACE_MORPHS, noseSize: 0.4, cheekbones: -0.25, browRidge: 0.25 },
        }),
      },
      {
        name: 'Золотистый ретривер',
        config: makePreset({
          primaryColor: '#d4a15d',
          secondaryColor: '#edd4aa',
          accentColor: '#285e46',
          eyeColor: '#523319',
          pattern: 'solid',
          finish: 'matte',
          styleVariant: 1,
          secondaryVariant: 1,
          gearVariant: 1,
          build: 1.08,
        }),
      },
    ],
  },
};

export interface RigInstance {
  fitError?: Record<string, number>;
  group: THREE.Group;
  skeleton: THREE.Skeleton;
  skeletonHelper: THREE.SkeletonHelper;
  bones: Record<string, THREE.Bone>;
  boneCount: number;
  update: (time: number, dt: number, animId: string, config: AppearanceConfig) => void;
  applyAppearance: (config: AppearanceConfig, anisotropy: number) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

const _worldPos = new THREE.Vector3();
const _worldDir = new THREE.Vector3();

function finishProps(finish: MaterialFinish): { roughness: number; metalness: number; clearcoat: number } {
  if (finish === 'metallic') return { roughness: 0.30, metalness: 0.68, clearcoat: 0.50 };
  if (finish === 'satin') return { roughness: 0.50, metalness: 0.12, clearcoat: 0.22 };
  return { roughness: 0.80, metalness: 0.02, clearcoat: 0.03 };
}

function makeEyeMesh(radius: number, mat: THREE.MeshPhysicalMaterial): THREE.Mesh {
  const g = new THREE.SphereGeometry(radius, 24, 20);
  g.rotateY(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = false;
  return m;
}

// Records the latest inputs under `slot` and reports whether they differ from the previous call.
function changedKey<K extends string>(keys: Record<K, string>, slot: K, ...inputs: (string | number | boolean)[]) {
  const key = inputs.join('|');
  if (keys[slot] === key) return false;
  keys[slot] = key;
  return true;
}

function collectDisposables(root: THREE.Object3D) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const skeletons = new Set<THREE.Skeleton>();
  root.traverse((o) => {
    // Meshes, points and lines all own a geometry and material(s).
    const m = o as THREE.Mesh;
    if (m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) {
      if (m.geometry) geos.add(m.geometry);
      if (Array.isArray(m.material)) m.material.forEach((x) => mats.add(x));
      else if (m.material) mats.add(m.material);
    }
    // Skinned meshes share a skeleton whose bone texture lives on the GPU.
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) skeletons.add((o as THREE.SkinnedMesh).skeleton);
  });
  return () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    skeletons.forEach((s) => s.dispose());
  };
}

// ============================================================================
// 1. PHOTOREALISTIC HUMAN (24 Bones, 1024px UV Face, GLSL Skin SSS, Hair Cards)
// ============================================================================

function buildHuman(initial: AppearanceConfig, anisotropy: number): RigInstance {
  const group = new THREE.Group();
  const { root, list, map: b, idx } = createBoneTree([
    { name: 'root', pos: [0, 0.96, 0] },
    { name: 'spine1', parent: 'root', pos: [0, 0.14, 0] },
    { name: 'spine2', parent: 'spine1', pos: [0, 0.16, 0] },
    { name: 'chest', parent: 'spine2', pos: [0, 0.16, 0] },
    { name: 'neck', parent: 'chest', pos: [0, 0.14, 0.008] },
    { name: 'head', parent: 'neck', pos: [0, 0.053, 0.01] },
    // Arms
    { name: 'shoulderL', parent: 'chest', pos: [0.162, 0.085, 0] },
    { name: 'upperArmL', parent: 'shoulderL', pos: [0.062, -0.025, 0] },
    { name: 'forearmL', parent: 'upperArmL', pos: [0.018, -0.28, 0.01] },
    { name: 'handL', parent: 'forearmL', pos: [0, -0.255, 0.02] },
    { name: 'shoulderR', parent: 'chest', pos: [-0.162, 0.085, 0] },
    { name: 'upperArmR', parent: 'shoulderR', pos: [-0.062, -0.025, 0] },
    { name: 'forearmR', parent: 'upperArmR', pos: [-0.018, -0.28, 0.01] },
    { name: 'handR', parent: 'forearmR', pos: [0, -0.255, 0.02] },
    // Legs
    { name: 'thighL', parent: 'root', pos: [0.102, -0.04, 0] },
    { name: 'calfL', parent: 'thighL', pos: [0, -0.43, 0.01] },
    { name: 'footL', parent: 'calfL', pos: [0, -0.42, -0.01] },
    { name: 'thighR', parent: 'root', pos: [-0.102, -0.04, 0] },
    { name: 'calfR', parent: 'thighR', pos: [0, -0.43, 0.01] },
    { name: 'footR', parent: 'calfR', pos: [0, -0.42, -0.01] },
    // Articulated Cloak Chain
    { name: 'cape1', parent: 'chest', pos: [0, 0.10, -0.125] },
    { name: 'cape2', parent: 'cape1', pos: [0, -0.36, -0.03] },
    { name: 'cape3', parent: 'cape2', pos: [0, -0.40, -0.02] },
    { name: 'jaw', parent: 'head', pos: [0, -0.04, 0.04] },
  ]);

  group.add(root);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);

  // Separate UV-mapped Face Skin Material vs Clean Body/Neck/Ear/Hand Skin Material (both with GLSL SSS!)
  const faceSkinMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    color: '#ffffff',
    roughness: 1.0, // Driven by 1024px roughnessMap (glossy lips & T-zone, soft matte cheeks!)
    metalness: 0.0,
    sheen: 0.05,
    sheenColor: new THREE.Color('#ffcab0'),
    normalScale: new THREE.Vector2(.15,.15),
  });
  applySkinSSS(faceSkinMat, '#ff693d', .21);

  const bodySkinMat = new THREE.MeshPhysicalMaterial({
    color: initial.primaryColor,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.05,
    sheenColor: new THREE.Color('#ffcab0'),
  });
  applySkinSSS(bodySkinMat, '#e84422', 0.28);

  const clothingMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.72,
    metalness: 0.06,
    sheen: 0.32,
    normalScale: new THREE.Vector2(0.85, 0.85),
  });
  const trouserMat = new THREE.MeshPhysicalMaterial({
    color: '#20242c',
    roughness: 0.78,
    metalness: 0.04,
    sheen: 0.25,
  });
  const bootMat = new THREE.MeshPhysicalMaterial({
    color: '#1b1817',
    roughness: 0.44,
    metalness: 0.12,
    clearcoat: 0.22,
  });
  const metalTrimMat = new THREE.MeshStandardMaterial({ color: '#c4a66c', roughness: 0.24, metalness: 0.9 });
  const capeMat = new THREE.MeshPhysicalMaterial({
    color: '#251e24',
    roughness: 0.86,
    metalness: 0.02,
    sheen: 0.45,
    side: THREE.DoubleSide,
  });

  // Alpha-Mapped Multi-Strand Hair Card Material + Underlying Scalp Base
  const hairCardMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    alphaTest: 0.24,
    roughness: 0.48,
    metalness: 0.06,
    sheen: 0.03,
    sheenColor: new THREE.Color('#3b3125'),
    normalScale: new THREE.Vector2(0.9, 0.9),
    side: THREE.DoubleSide,
  });
  const hairScalpMat = new THREE.MeshPhysicalMaterial({
    color: initial.accentColor,
    roughness: 0.65,
    metalness: 0.04,
    sheen: 0.4,
  });

  const eyeMatL = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: .32,
    clearcoat: .12,
    clearcoatRoughness: 0.02,
  });
  const eyeMatR = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: .32,
    clearcoat: .12,
    clearcoatRoughness: 0.02,
  });
  const glowTrimMat = new THREE.MeshStandardMaterial({
    color: initial.glowColor,
    emissive: new THREE.Color(initial.glowColor),
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  const addSkinned = (geom: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.SkinnedMesh(geom, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.bind(skeleton);
    group.add(m);
    return m;
  };

  // Sculpted Athletic Human Torso (Tailored silhouette, natural clavicle & shoulder taper)
  addSkinned(
    buildSculptedLoft(
      [
        { p: [0, 0.86, 0], rx: 0.158, ry: 0.104, w: [[idx.root, 1]], profile: 'humanTorso' },
        { p: [0, 0.96, 0.004], rx: 0.164, ry: 0.108, w: [[idx.root, 0.85], [idx.spine1, 0.15]], profile: 'humanTorso' },
        { p: [0, 1.08, 0.006], rx: 0.144, ry: 0.098, w: [[idx.root, 0.25], [idx.spine1, 0.75]], profile: 'humanTorso' },
        { p: [0, 1.20, 0.012], rx: 0.168, ry: 0.114, w: [[idx.spine1, 0.35], [idx.spine2, 0.65]], profile: 'humanTorso', pecDepth: 0.3 },
        { p: [0, 1.33, 0.016], rx: 0.205, ry: 0.130, w: [[idx.spine2, 0.25], [idx.chest, 0.75]], profile: 'humanTorso', pecDepth: 0.65 },
        { p: [0, 1.49, 0.008], rx: 0.217, ry: 0.118, w: [[idx.chest, 0.92], [idx.neck, 0.08]], profile: 'humanTorso', pecDepth: 0.35 },
        { p: [0, 1.535, 0.004], rx: 0.088, ry: 0.082, w: [[idx.chest, 0.55], [idx.neck, 0.45]], profile: 'humanTorso' },
      ],
      32,
      [1, 0, 0]
    ),
    clothingMat
  );

  // Subtle Sculpted Shirt / Jacket Collar Framing the Neck
  const shirtCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.069, 0.01, 10, 26),
    clothingMat
  );
  shirtCollar.rotation.x = Math.PI / 2 + 0.16;
  shirtCollar.position.set(0, 0.112, 0.008);
  b.chest.add(shirtCollar);

  // Occlusion under the chin travels with the skinned neck.
  const neckMat = bodySkinMat.clone();
  neckMat.vertexColors = true;
  applySkinSSS(neckMat,'#ff693d',.19);
  const neckMesh = addSkinned(
    buildSculptedLoft(
      [
        { p: [0, 1.47, 0.006], rx: 0.068, ry: 0.066, w: [[idx.chest, 0.45], [idx.neck, 0.55]], profile: 'limbMuscle' },
        { p: [0, 1.555, 0.01], rx: 0.052, ry: 0.055, w: [[idx.neck, 0.8], [idx.head, 0.2]], profile: 'limbMuscle' },
        { p: [0, 1.635, 0.012], rx: 0.044, ry: 0.046, w: [[idx.neck, 0.25], [idx.head, 0.75]], profile: 'limbMuscle' },
      ],
      22,
      [1, 0, 0]
    ),
    neckMat
  );
  const neckPos = neckMesh.geometry.attributes.position;
  const neckColor = new THREE.BufferAttribute(new Float32Array(neckPos.count*3),3);
  for (let i=0;i<neckPos.count;i++) {
    const k = THREE.MathUtils.smoothstep(neckPos.getY(i),1.48,1.61);
    const shade = .86-k*(.29+.37*THREE.MathUtils.smoothstep(neckPos.getZ(i),-.03,.06));
    neckColor.setXYZ(i,shade+.06,shade,shade*.95);
  }
  neckMesh.geometry.setAttribute('color',neckColor);

  // Sculpted Arms + Sleek Sleeves + Realistic Anatomical Sculpted Hands (ZERO BoxGeometry!)
  const bareHands: THREE.Group[] = [];
  const glovedHands: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const s = side > 0 ? 'L' : 'R';
    addSkinned(
      makeSkinnedLimb([
        { p: [side * 0.165, 1.45, 0], rx: 0.068, ry: 0.072, b0: idx.chest, b1: idx[`shoulder${s}`], blend: 0.65 },
        { p: [side * 0.222, 1.41, 0], rx: 0.062, ry: 0.066, b0: idx[`upperArm${s}`] },
        { p: [side * 0.236, 1.27, 0.005], rx: 0.050, ry: 0.054, b0: idx[`upperArm${s}`] },
        { p: [side * 0.240, 1.15, 0.01], rx: 0.042, ry: 0.044, b0: idx[`upperArm${s}`], b1: idx[`forearm${s}`], blend: 0.45 },
      ], 18),
      clothingMat
    );
    addSkinned(
      makeSkinnedLimb([
        { p: [side * 0.240, 1.15, 0.01], rx: 0.043, ry: 0.046, b0: idx[`upperArm${s}`], b1: idx[`forearm${s}`], blend: 0.65 },
        { p: [side * 0.242, 1.03, 0.018], rx: 0.039, ry: 0.041, b0: idx[`forearm${s}`] },
        { p: [side * 0.239, 0.915, 0.024], rx: 0.031, ry: 0.034, b0: idx[`forearm${s}`], b1: idx[`hand${s}`], blend: 0.55 },
      ], 16),
      clothingMat
    );
    const handB = b[`hand${s}`];
    const bare = buildAnatomicalHand(side, bodySkinMat);
    const gloved = buildAnatomicalHand(side, bootMat);
    handB.add(bare, gloved);
    bareHands.push(bare);
    glovedHands.push(gloved);
  }

  // Sculpted Trousers & Tailored Boots Grounded Flush at y = 0
  for (const side of [-1, 1]) {
    const s = side > 0 ? 'L' : 'R';
    const x = side * 0.102;
    addSkinned(
      makeSkinnedLimb([
        { p: [x, 0.94, 0], rx: 0.090, ry: 0.096, b0: idx.root, b1: idx[`thigh${s}`], blend: 0.55 },
        { p: [x, 0.72, 0.008], rx: 0.078, ry: 0.085, b0: idx[`thigh${s}`] },
        { p: [x, 0.50, 0.012], rx: 0.056, ry: 0.060, b0: idx[`thigh${s}`], b1: idx[`calf${s}`], blend: 0.5 },
        { p: [x, 0.30, -0.004], rx: 0.054, ry: 0.058, b0: idx[`calf${s}`] },
        { p: [x, 0.15, 0], rx: 0.045, ry: 0.048, b0: idx[`calf${s}`], b1: idx[`foot${s}`], blend: 0.3 },
      ], 18),
      trouserMat
    );
    addSkinned(
      makeSkinnedLimb([
        { p: [x, 0.16, 0], rx: 0.048, ry: 0.051, b0: idx[`calf${s}`], b1: idx[`foot${s}`], blend: 0.45 },
        { p: [x, 0.048, 0.015], rx: 0.048, ry: 0.046, b0: idx[`foot${s}`] },
        { p: [x, 0.032, 0.105], rx: 0.046, ry: 0.031, b0: idx[`foot${s}`] },
        { p: [x, 0.022, 0.152], rx: 0.032, ry: 0.022, b0: idx[`foot${s}`] },
      ], 16),
      bootMat
    );
  }

  // Flowing Articulated Skinned Cloak (Ranger / Knight / Mage only)
  const capeGeo = new THREE.PlaneGeometry(0.46, 0.92, 8, 12);
  capeGeo.translate(0, -0.46, 0);
  const cp = capeGeo.attributes.position;
  const cSi = new Uint16Array(cp.count * 4);
  const cSw = new Float32Array(cp.count * 4);
  for (let i = 0; i < cp.count; i++) {
    const cx = cp.getX(i);
    const cy = cp.getY(i);
    const t = Math.min(1, -cy / 0.92);
    const flare = 0.85 + t * 0.55;
    cp.setXYZ(i, cx * flare, 1.50 + cy, -0.135 - t * 0.06 + cx * cx * 0.4);
    if (t < 0.38) {
      const f = t / 0.38;
      cSi[i * 4] = idx.cape1; cSi[i * 4 + 1] = idx.cape2;
      cSw[i * 4] = 1 - f; cSw[i * 4 + 1] = f;
    } else {
      const f = (t - 0.38) / 0.62;
      cSi[i * 4] = idx.cape2; cSi[i * 4 + 1] = idx.cape3;
      cSw[i * 4] = 1 - f; cSw[i * 4 + 1] = f;
    }
  }
  capeGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(cSi, 4));
  capeGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(cSw, 4));
  capeGeo.computeVertexNormals();
  const capeMesh = addSkinned(capeGeo, capeMat);

  // =========================================================================
  // PHOTOREALISTIC 72x56 HUMAN HEAD + EXACTLY ALIGNED EYES + SCULPTED EARS
  // Zero floating eyebrow tubes, zero floating torus eyelids!
  // =========================================================================
  const headBone = b.head;
  const { mesh: faceMesh, applyMorphs: applyHumanFace, placeEye } = createSculptedHumanHead(faceSkinMat);
  faceMesh.position.set(0, 0.06, 0.008);
  headBone.add(faceMesh);

  // Cornea, lid and lash strips share the same surface samples.
  const lidMat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.81});
  const eyeMeshes: { side: number; mesh: THREE.Mesh }[] = [];
  const earMat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.76});
  const earMeshes: { side: number; mesh: THREE.Mesh }[] = [];
  for (const side of [-1, 1]) {
    const lens = new THREE.PlaneGeometry(1,1,40,14);
    lens.setAttribute('color',new THREE.BufferAttribute(new Float32Array(lens.attributes.uv.count*3),3));
    eyeMatL.vertexColors = eyeMatR.vertexColors = true;
    lens.clearGroups();
    lens.addGroup(0,240,1);
    lens.addGroup(240,240,2);
    lens.addGroup(480,2400,0);
    lens.addGroup(2880,480,1);
    const lash = new THREE.MeshStandardMaterial({ color: 0x674037, roughness: .9 });
    const eye = new THREE.Mesh(lens,[side>0 ? eyeMatL : eyeMatR,lidMat,lash]);
    eye.position.copy(faceMesh.position);
    headBone.add(eye);
    eyeMeshes.push({ side, mesh: eye });

    // Sculpted anatomical human outer ear (clean bodySkinMat with SSS!)
    const ear = createSculptedHumanEar(side, earMat);
    ear.position.set(side * 0.0875, 0.056, -0.004);
    ear.rotation.y = side * 0.22;
    ear.rotation.z = -side * 0.08;
    headBone.add(ear);
    earMeshes.push({ side, mesh: ear });
  }

  // Scalp and side part
  const swept = new THREE.Group();
  const crown = new THREE.PlaneGeometry(1, 1, 192, 52);
  const v = crown.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const a = (v.getX(i) + .5) * Math.PI * 2;
    const t = v.getY(i) + .5;
    const edge = .89 + .65 * THREE.MathUtils.smoothstep(1 - Math.cos(a), .04, .8)
      + .42 * Math.max(0, -Math.cos(a)) + .016*Math.cos(7*a) + .008*Math.sin(41*a) + .088*Math.sin(2*a);
    const phi = t * edge;
    const r = Math.sin(phi);
    const strand = a + .3 * Math.sin(a) * (1 - t);
    const ridge = .00065 * Math.sin(strand*45) + .0004 * Math.sin(strand*88);
    v.setXYZ(i, (.09 + ridge) * r * Math.sin(a), .06 + (.131 + ridge) * Math.cos(phi),
      (.119 + ridge)*r*Math.cos(a) + .003);
  }
  crown.computeVertexNormals();
  const hair = new THREE.MeshStandardMaterial({color:initial.accentColor,roughness:.81,side:THREE.DoubleSide});
  const hairBaseCap = new THREE.Mesh(crown, hair);
  headBone.add(hairBaseCap);
  const frame = new THREE.MeshStandardMaterial({color:0x111015,roughness:.51});
  const chrome = new THREE.MeshStandardMaterial({color:0xe4e5da,metalness:.48,roughness:.27});
  const pipe = (p:number[][],r:number,mat:THREE.Material,group:THREE.Group,loop=false) => {
    const curve = new THREE.CatmullRomCurve3(p.map(([x,y,z])=>new THREE.Vector3(x,y,z).multiplyScalar(.001)),loop);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve,loop?64:20,r*.001,6,loop),mat));
  };
  const glasses = new THREE.Group();
  headBone.add(glasses);
  const lens = new THREE.ShaderMaterial({
    side:THREE.DoubleSide,
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
    float rnd(vec2 a){return fract(sin(dot(a,vec2(17.21,41.37)))*5356.3);}
    void main(){
      vec2 q=p/vec2(28.,20.);
      float x=q.x+.14*q.y*q.y+sign(p.x)*.3;
      float y=q.y+.16*q.x*q.x+.05*sin(x*7.);
      vec3 c=mix(vec3(.055,.10,.19),vec3(.14,.55,.42),smoothstep(-.93,.08,y));
      c=mix(c,vec3(.12,.74,.94),smoothstep(.05,1.,y));
      for(int i=0;i<8;i++){
        float a=float(i);
        float u=fract((x+y*(rnd(vec2(a,1.))-.5)*.55)*.77+a*.313);
        if(y>.1+.4*rnd(vec2(a,4.)) && u<.086)c*=.51;
      }
      if(y>.12 && abs(fract(x*1.7+.23*y)-.55)<.048+.07*y)c=mix(c,vec3(.84,1.,1.),.84);
      if(abs(y)<.24+.11*sin(x*5.)) c*=.4+.6*rnd(floor(vec2(x,y)*36.));
      if(y<-.12)c*=.55+.45*rnd(floor(vec2(x*16.,y*27.)));
      c*=1.-.3*dot(q,q);
      gl_FragColor=vec4(c,1.);
    }`});
  for(const s of [-1,1]){
    const ring:number[][]=[];
    const verts=[0,0,1.8], index:number[]=[];
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32;
      const pow=(x:number)=>Math.sign(x)*Math.abs(x)**.58;
      const y=pow(Math.sin(a));
      const x=pow(Math.cos(a))*(29.4+2.4*y);
      ring.push([x,y*20,0]);
      verts.push(x,20*y,0);
      index.push(0,i+1,1+(i+1)%64);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    geo.setIndex(index);
    const rim = new THREE.Group();
    const glass = new THREE.Mesh(geo,lens);
    glass.scale.setScalar(.001);
    rim.add(glass);
    pipe(ring,2.55,frame,rim,true);
    rim.position.set(s*.039,.075,.128);
    rim.rotation.y=s*.22;
    glasses.add(rim);
    pipe([[s*65,91,122],[s*73,90,117],[s*83,84,66],[s*88,74,0]],3.1,frame,glasses);
    for (const d of [0,3]){
      const stud = new THREE.Mesh(new THREE.SphereGeometry(.0012,8,6),chrome);
      stud.position.set(s*.067,(92-d)*.001,.125);
      glasses.add(stud);
    }
  }
  pipe([[-10,87,134],[-6,91,135],[6,91,135],[10,87,134]],4,frame,glasses);
  pipe([[-13,94,133],[0,94,135],[13,94,133]],2.5,frame,glasses);
  // Part to temples. One indexed surface for both banks of overlapping, tapered locks.
  const comb = new THREE.PlaneGeometry(1,1,28,799);
  comb.setIndex(null);
  const cpHair = comb.attributes.position;
  const trim: number[] = [];
  const tint = new THREE.BufferAttribute(new Float32Array(cpHair.count*3),3);
  const wave = Math.sin;
  function combHair(style:number) {
    for (let lock=0; lock<400; lock++) {
      const right = lock<200;
      const f = (lock%200)/199, front = (1-f)**4;
      const end = wave(lock*71)*.038 + wave(lock*15)*.034;
      for (let j=0;j<=28;j++) {
        const t = j/28;
        const bend = wave(Math.PI*t);
        const spread = (1-.82*t**8)*.009;
        for (let k=0;k<2;k++) {
          const l = f+(k-.5)*spread*1.55;
          const a = -.876+2.41*l - .048*wave(t*8+f*4)+.023*wave(114*lock);
          const lift = Math.cos(a);
          const s = t*(1+end);
          const twist = (right ? 1.97 : -1.08)*s - .38+.012*wave(23*l)*(1-t)**3;
          const r = Math.sin(twist);
          const ridge = 1.5*wave(f*51+2*t)+1.3*wave(f*22+7*t)+1.53*wave(lock*17);
          let x = (87+ridge)*r + (right ? 19 : -4)*front*s**5;
          let y = 60 + (126+ridge)*lift*Math.cos(twist) + bend*(right?4:3)
            + (right ? 12-30*t*t : 2)*front*t - 34*f*s*s + 16*front*(1-t)**5 + (right?0:4)*t;
          let z = -115*Math.sin(a)*(1-.64*s*s) - 19*s*s + front*(right ? 46 : 10)*s+front*16*bend-9*front*(1-t)**3;
          if (style !== 7) {
            const fade = style === 0;
            const u = right ? l : -l;
            const arc = (fade ? -.88 : -.94) + (fade?2.43:2.11)*s;
            const phi = u*(fade ? .98:1.46);
            const fall = Math.cos(phi);
            x = (85+ridge)*Math.sin(phi)+bend*(fade?14:2);
            y = 60 + (131+ridge)*Math.cos(arc)*fall + (fade?17:3)*bend;
            z = -(117+ridge)*Math.sin(arc)*fall;
          }
          const i = (lock*2+k)*29+j;
          cpHair.setXYZ(i,x*.001,y*.001,z*.001);
          const light = (.66+.26*wave(85*lock)+.18*wave(13*lock+6*t))*(k ? .79:1.14);
          tint.setXYZ(i,light,light,light);
          if (!comb.index && !k && j) trim.push(i-1,i+28,i,i,i+28,i+29);
        }
      }
    }
    cpHair.needsUpdate = tint.needsUpdate = true;
    if (!comb.index) comb.setIndex(trim);
    comb.computeVertexNormals();
    comb.computeBoundingSphere();
  }
  comb.setAttribute('color',tint);
  const lockMat = hair.clone();
  lockMat.vertexColors = true;
  lockMat.roughness = .77;
  lockMat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 strand;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nstrand=uv;');
    shader.fragmentShader = 'varying vec2 strand;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
      float s = strand.y*3400. + 1.7*sin(8.*strand.x+strand.y*16.);
      float fiber = fract(sin(floor(s)*413.8)*2451.);
      diffuseColor.rgb *= .23 + fiber*1.68;
      diffuseColor.rgb += .009*pow(fiber,5.);
      if(strand.x > .965+.035*fiber) discard;`);
  };
  swept.add(new THREE.Mesh(comb,lockMat));
  headBone.add(swept);
  const shirt = new THREE.Group();
  b.chest.add(shirt);
  const plaid = new THREE.ShaderMaterial({
    side:THREE.DoubleSide,
    uniforms:{tan:{value:0}},
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float tan; varying vec2 p;
      void main(){
        vec2 u=fract(p*vec2(2.5,3.)+vec2(p.y*.64,p.x*.38));
        vec2 q=abs(u-.5);
        float a=step(.24,q.x)+step(.24,q.y);
        vec3 c=mix(vec3(.53,.097,.19),vec3(.83,.73,.6),tan);
        c=mix(c,vec3(.058,.056,.085),min(.94,a*.50));
        if(min(abs(q.x-.205),abs(q.y-.205))<.019)c=mix(c,vec3(.96,.88,.79),.69);
        if(min(q.x,q.y)<.02)c*=.55;
        gl_FragColor=vec4(c*(.74+.14*cos(25.*p.x)+.09*sin(37.*p.y)),1.);
      }`});
  for (const side of [-1,1]) {
    const cloth = new THREE.PlaneGeometry(1,1,24,24);
    const p=cloth.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)+.5,t=.5-p.getY(i);
      p.setXYZ(i,side*(.046+.012*Math.sin(t*5)+.182*u+.018*t),
        .16-.092*u-.23*t+.012*Math.cos(3*u),.026+.139*Math.sin(t*1.7+.41)-.073*u+.006*Math.sin(u*21));
    }
    shirt.add(new THREE.Mesh(cloth,plaid));
  }

  const hairStyles: THREE.Group[] = [];

  hairStyles.push(new THREE.Group());
  // 1: Long Flowing Natural Layered Hair (28 wispy cascading ribbon cards)
  const longCards: HairRibbonSpec[] = [];
  for (let layer = 0; layer < 2; layer++) {
    const rOff = layer * 0.011;
    const count = 14;
    for (let i = 0; i < count; i++) {
      const ang = ((i / (count - 1)) - 0.5) * 2.55;
      const sx = Math.sin(ang);
      const cz = -Math.cos(ang);
      longCards.push({
        pts: [
          [sx * (0.042 + rOff), 0.176 + rOff * 0.4, cz * 0.038 + 0.01],
          [sx * (0.098 + rOff), 0.115, cz * (0.098 + rOff)],
          [sx * (0.112 + rOff), -0.02, cz * (0.108 + rOff) - 0.015],
          [sx * (0.104 + rOff), -0.17 - layer * 0.03, cz * (0.096 + rOff) - 0.025],
        ],
        width: 0.056,
        tipWidth: 0.032,
        twist: sx * 0.25,
      });
    }
  }
  // Face-framing front bangs
  for (const side of [-1, 1]) {
    longCards.push({
      pts: [
        [side * 0.024, 0.172, 0.078],
        [side * 0.078, 0.112, 0.072],
        [side * 0.095, 0.015, 0.048],
      ],
      width: 0.044,
      tipWidth: 0.022,
    });
  }
  hairStyles.push(buildHairCardGroup(longCards, hairCardMat));

  // 2: High Swept Ponytail + Loose Wispy Temple Strands
  const ponyCards: HairRibbonSpec[] = [];
  for (let i = 0; i < 10; i++) {
    const s = (i - 4.5) / 4.5;
    ponyCards.push({
      pts: [
        [s * 0.052, 0.158, 0.068 - Math.abs(s) * 0.022],
        [s * 0.065, 0.186 - Math.abs(s) * 0.016, 0.0],
        [s * 0.02, 0.152, -0.102],
      ],
      width: 0.042,
      tipWidth: 0.022,
    });
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    ponyCards.push({
      pts: [
        [Math.cos(a) * 0.014, 0.148 + Math.sin(a) * 0.012, -0.105],
        [Math.cos(a) * 0.038, 0.062, -0.152 + Math.sin(a) * 0.014],
        [Math.cos(a) * 0.044, -0.075, -0.164 + Math.sin(a) * 0.018],
        [Math.cos(a) * 0.028, -0.215, -0.142],
      ],
      width: 0.046,
      tipWidth: 0.022,
    });
  }
  for (const side of [-1, 1]) {
    ponyCards.push({
      pts: [
        [side * 0.064, 0.142, 0.062],
        [side * 0.082, 0.065, 0.068],
        [side * 0.070, -0.022, 0.052],
      ],
      width: 0.028,
      tipWidth: 0.012,
    });
  }
  hairStyles.push(buildHairCardGroup(ponyCards, hairCardMat));

  hairStyles.push(new THREE.Group());
  // 4: Textured Coiled Afro Hair Crown
  hairStyles.push(buildAfroHairCrown(hairScalpMat));

  // 5: Sculpted Braided Locs / Dreadlocks
  hairStyles.push(buildBraidedLocsHair(hairScalpMat));

  // 6: Viking Swept Crest
  const vikingCards: HairRibbonSpec[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const s = ((i % 3) - 1) * 0.018;
    vikingCards.push({
      pts: [
        [s, 0.170 - t * 0.036, 0.082 - t * 0.18],
        [s * 1.4, 0.232 - t * 0.042, 0.045 - t * 0.20],
        [s * 1.1, 0.205 - t * 0.07, -0.025 - t * 0.20],
      ],
      width: 0.046,
      tipWidth: 0.024,
    });
  }
  hairStyles.push(buildHairCardGroup(vikingCards, hairCardMat));
  hairStyles.forEach((hs) => headBone.add(hs));

  // Beard styles 4 and 5 are drawn directly in skin UVs.
  const beardStyles: THREE.Group[] = [new THREE.Group()];
  // 1: Short Trimmed Beard Cards hugging jawline
  beardStyles.push(
    buildHairCardGroup(
      Array.from({ length: 9 }, (_, i) => {
        const s = (i - 4) / 4;
        return {
          pts: [
            [s * 0.068, 0.022, 0.044 + (1 - Math.abs(s)) * 0.046],
            [s * 0.048, -0.024, 0.066 + (1 - Math.abs(s)) * 0.036],
            [s * 0.024, -0.060, 0.082 + (1 - Math.abs(s)) * 0.018],
          ] as [number, number, number][],
          width: 0.034,
          tipWidth: 0.018,
        };
      }),
      hairCardMat,
      [0, 0.02, 0.01]
    )
  );
  // 2: Full Sculpted Beard + Mustache Cards
  beardStyles.push(
    buildHairCardGroup(
      [
        ...Array.from({ length: 11 }, (_, i) => {
          const s = (i - 5) / 5;
          return {
            pts: [
              [s * 0.072, 0.020, 0.044 + (1 - Math.abs(s)) * 0.048],
              [s * 0.052, -0.045, 0.078 + (1 - Math.abs(s)) * 0.032],
              [s * 0.026, -0.118 + Math.abs(s) * 0.045, 0.090 + (1 - Math.abs(s)) * 0.02],
            ] as [number, number, number][],
            width: 0.042,
            tipWidth: 0.022,
          };
        }),
        { pts: [[0, 0.018, 0.104], [0.026, 0.012, 0.098], [0.046, -0.012, 0.082]], width: 0.022, tipWidth: 0.01 },
        { pts: [[0, 0.018, 0.104], [-0.026, 0.012, 0.098], [-0.046, -0.012, 0.082]], width: 0.022, tipWidth: 0.01 },
      ],
      hairCardMat,
      [0, 0.02, 0.01]
    )
  );
  // 3: Goatee & Mustache Cards
  beardStyles.push(
    buildHairCardGroup(
      [
        { pts: [[0, -0.018, 0.098], [0, -0.058, 0.102], [0, -0.092, 0.092]], width: 0.036, tipWidth: 0.016 },
        { pts: [[0.018, -0.018, 0.095], [0.016, -0.055, 0.096], [0.008, -0.082, 0.088]], width: 0.026, tipWidth: 0.012 },
        { pts: [[-0.018, -0.018, 0.095], [-0.016, -0.055, 0.096], [-0.008, -0.082, 0.088]], width: 0.026, tipWidth: 0.012 },
        { pts: [[0, 0.018, 0.104], [0.024, 0.012, 0.098], [0.038, -0.008, 0.086]], width: 0.020, tipWidth: 0.01 },
        { pts: [[0, 0.018, 0.104], [-0.024, 0.012, 0.098], [-0.038, -0.008, 0.086]], width: 0.020, tipWidth: 0.01 },
      ],
      hairCardMat,
      [0, 0.02, 0.01]
    )
  );
  beardStyles.forEach((bs) => headBone.add(bs));

  // =========================================================================
  // Toggleable Wardrobe & RPG Equipment Sets (Modern / Ranger / Knight / Mage)
  // =========================================================================
  const pauldronGroups: THREE.Group[] = [];
  const chestPlate = new THREE.Group();
  const mageCollar = new THREE.Group();
  const rangerBelt = new THREE.Group();

  for (const side of [-1, 1]) {
    const shBone = side > 0 ? b.shoulderL : b.shoulderR;
    const pGroup = new THREE.Group();
    for (let layer = 0; layer < 2; layer++) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.094 - layer * 0.01, 16, 12, 0, Math.PI * 1.2, 0, Math.PI * 0.55),
        layer === 0 ? clothingMat : metalTrimMat
      );
      dome.scale.set(1.12, 0.84, 1.04);
      dome.position.set(side * (0.04 + layer * 0.014), 0.02 - layer * 0.042, 0);
      dome.rotation.z = -side * (0.42 + layer * 0.22);
      dome.rotation.y = side > 0 ? -Math.PI * 0.1 : Math.PI * 0.9;
      dome.castShadow = true;
      pGroup.add(dome);
    }
    shBone.add(pGroup);
    pauldronGroups.push(pGroup);
  }

  // Contoured Curved Breastplate (curves smoothly around the torso instead of a flat slab!)
  const plateArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.155, 0.30, 22, 4, true, -Math.PI * 0.36, Math.PI * 0.72),
    clothingMat
  );
  plateArc.scale.set(1.12, 1, 0.74);
  plateArc.position.set(0, -0.02, 0.028);
  plateArc.castShadow = true;
  chestPlate.add(plateArc);
  const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), metalTrimMat);
  chestCrest.scale.set(0.8, 1.35, 0.4);
  chestCrest.position.set(0, 0.02, 0.165);
  chestPlate.add(chestCrest);
  b.chest.add(chestPlate);

  // Battle Mage High Collar + Runic Medallion
  const collarRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.10, 0.12, 20, 1, true, Math.PI * 0.35, Math.PI * 1.3),
    clothingMat
  );
  collarRing.position.set(0, 0.155, -0.01);
  mageCollar.add(collarRing);
  const runeGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), glowTrimMat);
  runeGem.position.set(0, 0.02, 0.145);
  mageCollar.add(runeGem);
  b.chest.add(mageCollar);

  // Ranger Leather Baldric Strap
  const baldric = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 8, 28), bootMat);
  baldric.scale.set(1.04, 1.24, 0.72);
  baldric.rotation.z = 0.65;
  baldric.position.set(0, -0.06, 0.01);
  rangerBelt.add(baldric);
  b.chest.add(rangerBelt);

  // Sleek Tailored Waist Belt + Rounded Buckle
  const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.017, 10, 28), bootMat);
  waistBelt.rotation.x = Math.PI / 2;
  waistBelt.scale.set(1.05, 0.70, 1);
  waistBelt.position.set(0, 0.04, 0.005);
  b.root.add(waistBelt);
  const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 8, 16), metalTrimMat);
  buckle.position.set(0, 0.04, 0.125);
  b.root.add(buckle);

  let faceTex: PBRTextureSet | null = null;
  let clothTex: PBRTextureSet | null = null;
  let hairTex: HairCardTextures | null = null;
  let eyeTexL: THREE.CanvasTexture | null = null;
  let eyeTexR: THREE.CanvasTexture | null = null;

  let last: AppearanceConfig | undefined;
  const fitError: Record<string, number> = {};
  const applyAppearance = (cfg: AppearanceConfig, aniso: number) => {
    const isMetalGear = cfg.pattern === 'obsidian' || cfg.gearVariant === 2;
    const changed = (...keys: (keyof AppearanceConfig)[]) => keys.some(k => last?.[k] !== cfg[k]);
    const skinChanged = !last || (['eyeSlant','eyeSize','browRidge','browHeight','noseSize','noseWidth','cheekbones','noseBridge',
      'mouthCurve','lipWidth','lipFullness'] as const).some(k => cfg.faceMorphs[k] !== last!.faceMorphs[k]);
    if (!faceTex || skinChanged || changed('primaryColor', 'accentColor', 'faceMarking', 'glowColor', 'blush', 'freckles',
        'stubble', 'secondaryVariant', 'spots')) {
      const next = createHumanFaceTextures(cfg.primaryColor, cfg.accentColor, cfg.faceMarking, cfg.glowColor,
        cfg.blush, cfg.freckles, cfg.stubble, cfg.faceMorphs, aniso, cfg.secondaryVariant, cfg.spots);
      faceTex?.dispose();
      faceTex = next;
    }
    if (!clothTex || changed('secondaryColor', 'pattern', 'gearVariant')) {
      clothTex?.dispose();
      clothTex = createArmorTextures(cfg.secondaryColor, isMetalGear, aniso);
    }
    if (!hairTex || changed('accentColor')) {
      hairTex?.dispose();
      hairTex = createHairCardTextures(cfg.accentColor, aniso);
    }
    if (!eyeTexL || !eyeTexR || changed('eyeColor', 'eyeColorR', 'heterochromia')) {
      eyeTexL?.dispose();
      eyeTexR?.dispose();
      eyeTexL = createEyeTexture(cfg.eyeColor, false, aniso);
      eyeTexR = createEyeTexture(cfg.heterochromia ? cfg.eyeColorR : cfg.eyeColor, false, aniso);
    }

    const fp = finishProps(cfg.finish);
    faceSkinMat.map = faceTex.map;
    faceSkinMat.normalMap = faceTex.normalMap;
    faceSkinMat.roughnessMap = faceTex.roughnessMap ?? null;
    faceSkinMat.needsUpdate = true;

    bodySkinMat.color.set(cfg.primaryColor);
    lidMat.color.set(cfg.primaryColor);
    earMat.color.set(cfg.primaryColor);
    neckMat.color.copy(bodySkinMat.color);

    clothingMat.map = clothTex.map;
    clothingMat.normalMap = clothTex.normalMap;
    clothingMat.roughness = isMetalGear ? Math.min(fp.roughness, 0.34) : Math.max(fp.roughness, 0.62);
    clothingMat.metalness = isMetalGear ? Math.max(fp.metalness, 0.68) : fp.metalness;
    clothingMat.clearcoat = isMetalGear ? 0.52 : fp.clearcoat * 0.5;
    clothingMat.needsUpdate = true;

    hairCardMat.color.set(cfg.accentColor).lerp(new THREE.Color(0xffffff),.4);
    hairCardMat.map = hairTex.map;
    hairCardMat.alphaMap = hairTex.alphaMap;
    hairCardMat.normalMap = hairTex.normalMap;
    hairCardMat.needsUpdate = true;
    hairScalpMat.color.set(cfg.accentColor).multiplyScalar(0.82);

    capeMat.color.set(cfg.secondaryColor).multiplyScalar(0.55);
    glowTrimMat.color.set(cfg.glowColor);
    glowTrimMat.emissive.set(cfg.glowColor);
    glowTrimMat.emissiveIntensity = 0.6 + cfg.glowIntensity;

    eyeMatL.map = eyeTexL; eyeMatL.needsUpdate = true;
    eyeMatR.map = eyeTexR; eyeMatR.needsUpdate = true;

    swept.visible = [0,3,7].includes(cfg.styleVariant);
    if (swept.visible && changed('styleVariant')) combHair(cfg.styleVariant);
    glasses.visible = cfg.glasses === 1;
    shirt.visible = cfg.gearVariant >= 4;
    shirtCollar.visible = !shirt.visible;
    plaid.uniforms.tan.value = Number(cfg.gearVariant === 5);
    swept.scale.x = 1 + .13*cfg.faceMorphs.faceWidth;
    glasses.scale.x = 1 + .1*cfg.faceMorphs.faceWidth;
    hair.color.set(cfg.accentColor);
    lockMat.color.copy(hair.color);
    hairBaseCap.visible = cfg.styleVariant !== 6;
    const headWidthScale = 1 + cfg.faceMorphs.faceWidth * 0.13;
    const beardWidthScale = 1 + cfg.faceMorphs.faceWidth * 0.11 + cfg.faceMorphs.jawWidth * 0.12;
    hairBaseCap.scale.set(headWidthScale, 1, swept.visible ? .985 : 1);
    hairStyles.forEach((hs, i) => {
      hs.visible = i === cfg.styleVariant;
      hs.scale.set(headWidthScale, 1, 1);
    });
    beardStyles.forEach((bs, i) => {
      bs.visible = i === cfg.secondaryVariant;
      bs.scale.set(beardWidthScale, 1, 1);
    });

    // Gear sets: 0 = Modern Portrait, 1 = Ranger, 2 = Knight, 3 = Battle Mage
    const useGloves = cfg.gearVariant === 1 || cfg.gearVariant === 2;
    bareHands.forEach((h) => { h.visible = !useGloves; });
    glovedHands.forEach((h) => { h.visible = useGloves; });
    pauldronGroups.forEach((pg) => { pg.visible = cfg.gearVariant === 2; });
    chestPlate.visible = cfg.gearVariant === 2;
    mageCollar.visible = cfg.gearVariant === 3;
    rangerBelt.visible = cfg.gearVariant === 1;
    capeMesh.visible = cfg.gearVariant > 0 && cfg.gearVariant < 4;

    const reshape = changed('faceMorphs', 'portrait');
    if (!reshape) { last = cfg; return; }
    const field = applyHumanFace(cfg.faceMorphs, cfg.portrait);
    // Remember the config only after the fit succeeded, so a failed fit is retried next time.
    last = cfg;
    for (const k in fitError) delete fitError[k];
    Object.assign(fitError, field?.error);
    const m = cfg.faceMorphs;
    for (const {side,mesh} of eyeMeshes) placeEye(mesh,side,m);
    for (const {side,mesh} of earMeshes) {
      mesh.position.set(side*.076*(1+.135*m.faceWidth),.054,.006);
      mesh.rotation.y = -side*(.38+.35*m.earAngle);
      mesh.scale.setScalar(1+.26*m.earSize);
      if (field) {
        const p = mesh.position;
        const [x,y,z] = field.move(p.x*1000,p.y*1000-60,p.z*1000-8);
        p.set(p.x+x/1000,p.y+y/1000,p.z+z/1000);
      }
    }
  };

  applyAppearance(initial, anisotropy);
  const skeletonHelper = new THREE.SkeletonHelper(root);
  skeletonHelper.visible = false;

  const update = (t: number, _dt: number, animId: string, cfg: AppearanceConfig) => {
    list.forEach((bn) => bn.rotation.set(0, 0, 0));
    b.root.position.set(0, 0.96, 0);

    const w = cfg.build;
    const sh = cfg.shoulderWidth;
    b.spine1.scale.set(w, 1, w);
    b.chest.scale.set(sh, 1, w);
    // spine1 (w,1,w) x chest (sh,1,w) gives (w*sh,1,w*w); cancel it fully so the head and arms
    // keep a uniform scale and do not shear when they rotate.
    b.neck.scale.set(1 / (w * sh), 1, 1 / (w * w));
    b.shoulderL.scale.set(1 / (w * sh), 1, 1 / (w * w));
    b.shoulderR.scale.set(1 / (w * sh), 1, 1 / (w * w));
    group.scale.setScalar(cfg.scale);

    const capeSway = Math.sin(t * 2.2) * 0.055;
    b.cape1.rotation.x = 0.08 + capeSway;
    b.cape2.rotation.x = 0.06 + Math.sin(t * 2.2 - 0.8) * 0.075;
    b.cape3.rotation.x = Math.sin(t * 2.2 - 1.6) * 0.095;

    if (animId === 'idle') {
      const br = Math.sin(t * 1.85);
      b.root.position.y = 0.96 + br * 0.007;
      b.root.rotation.y = -0.14;
      b.chest.rotation.y = 0.10;
      b.chest.rotation.x = br * 0.02;
      b.head.rotation.y = 0.05 + Math.sin(t * 0.65) * 0.11;
      b.head.rotation.z = Math.sin(t * 0.45) * 0.025;
      b.upperArmL.rotation.z = 0.09 + br * 0.015;
      b.upperArmR.rotation.z = -0.09 - br * 0.015;
      b.forearmL.rotation.x = -0.16;
      b.forearmR.rotation.x = -0.20;
      b.thighL.rotation.z = 0.04;
      b.thighR.rotation.z = -0.04;
    } else if (animId === 'combat') {
      const br = Math.sin(t * 3.8);
      b.root.position.y = 0.86 + br * 0.018;
      b.root.rotation.y = -0.45;
      b.spine1.rotation.x = 0.16;
      b.chest.rotation.y = 0.28;
      b.head.rotation.y = 0.22;
      b.head.rotation.x = -0.1;
      b.thighL.rotation.x = -0.42;
      b.calfL.rotation.x = 0.65;
      b.thighR.rotation.x = 0.25;
      b.calfR.rotation.x = 0.35;
      b.upperArmL.rotation.set(-0.75 + br * 0.05, 0.2, 0.35);
      b.forearmL.rotation.x = -1.25;
      b.upperArmR.rotation.set(-0.55 - br * 0.05, -0.3, -0.45);
      b.forearmR.rotation.x = -1.4;
      b.cape1.rotation.x = 0.32 + br * 0.06;
    } else if (animId === 'walk') {
      const s = t * 4.8;
      const stride = Math.sin(s);
      const lift = Math.cos(s);
      b.root.position.y = 0.95 + Math.abs(Math.cos(s)) * 0.036;
      b.root.rotation.y = stride * 0.08;
      b.chest.rotation.y = -stride * 0.14;
      b.spine1.rotation.x = 0.05;
      b.thighL.rotation.x = -stride * 0.55;
      b.calfL.rotation.x = Math.max(0, -lift * 0.72 + 0.14);
      b.thighR.rotation.x = stride * 0.55;
      b.calfR.rotation.x = Math.max(0, lift * 0.72 + 0.14);
      b.upperArmL.rotation.x = stride * 0.45;
      b.upperArmL.rotation.z = 0.08;
      b.forearmL.rotation.x = -0.22 - Math.max(0, -stride) * 0.35;
      b.upperArmR.rotation.x = -stride * 0.45;
      b.upperArmR.rotation.z = -0.08;
      b.forearmR.rotation.x = -0.22 - Math.max(0, stride) * 0.35;
      b.cape1.rotation.x = 0.28 + Math.abs(stride) * 0.1;
    } else if (animId === 'run') {
      const s = t * 8.4;
      const stride = Math.sin(s);
      const lift = Math.cos(s);
      b.root.position.y = 0.92 + Math.abs(Math.sin(s)) * 0.11;
      b.spine1.rotation.x = 0.24;
      b.chest.rotation.y = -stride * 0.24;
      b.head.rotation.x = -0.18;
      b.thighL.rotation.x = -stride * 0.92 - 0.12;
      b.calfL.rotation.x = Math.max(0.1, -lift * 1.15 + 0.35);
      b.thighR.rotation.x = stride * 0.92 - 0.12;
      b.calfR.rotation.x = Math.max(0.1, lift * 1.15 + 0.35);
      b.upperArmL.rotation.x = stride * 0.88;
      b.upperArmL.rotation.z = 0.14;
      b.forearmL.rotation.x = -1.2;
      b.upperArmR.rotation.x = -stride * 0.88;
      b.upperArmR.rotation.z = -0.14;
      b.forearmR.rotation.x = -1.2;
      b.cape1.rotation.x = 0.72 + Math.sin(s * 2) * 0.1;
    } else if (animId === 'jump') {
      const p = (t * 1.3) % 1;
      const air = p > 0.22 && p < 0.78 ? Math.sin(((p - 0.22) / 0.56) * Math.PI) : 0;
      const crouch = p <= 0.22 ? Math.sin((p / 0.22) * Math.PI) : p >= 0.78 ? Math.sin(((p - 0.78) / 0.22) * Math.PI) : 0;
      b.root.position.y = 0.96 + air * 0.5 - crouch * 0.22;
      b.spine1.rotation.x = crouch * 0.34 - air * 0.1;
      b.thighL.rotation.x = -crouch * 0.75 - air * 0.45;
      b.calfL.rotation.x = crouch * 1.3 + air * 0.8;
      b.thighR.rotation.x = -crouch * 0.75 - air * 0.45;
      b.calfR.rotation.x = crouch * 1.3 + air * 0.8;
      b.upperArmL.rotation.x = -air * 1.45 + crouch * 0.5;
      b.upperArmR.rotation.x = -air * 1.45 + crouch * 0.5;
      b.cape1.rotation.x = 0.25 + air * 0.65;
    } else if (animId === 'salute') {
      const br = Math.sin(t * 2.0);
      b.root.rotation.y = -0.22;
      b.chest.rotation.y = 0.16;
      b.chest.rotation.x = -0.05 + br * 0.02;
      b.head.rotation.y = 0.08;
      b.upperArmL.rotation.z = 0.12;
      b.forearmL.rotation.x = -0.28;
      b.upperArmR.rotation.set(-0.42, 0.25, -0.35);
      b.forearmR.rotation.set(-1.15, 0.45, 0.25);
      b.thighL.rotation.z = 0.06;
      b.thighR.rotation.z = -0.06;
    }
    const legs = cfg.featureScale;
    b.thighL.scale.y = b.thighR.scale.y = legs;
    b.footL.scale.y = b.footR.scale.y = 1 / legs;
    b.root.position.y += .85 * (legs - 1);
  };

  const cleanupMeshes = collectDisposables(group);
  return {
    fitError,
    group,
    skeleton,
    skeletonHelper,
    bones: b,
    boneCount: list.length,
    update,
    applyAppearance,
    setWireframe: (w) => {
      [faceSkinMat, bodySkinMat, clothingMat, trouserMat, bootMat, capeMat, hairCardMat, hairScalpMat].forEach((m) => {
        m.wireframe = w;
      });
    },
    dispose: () => {
      faceTex?.dispose();
      clothTex?.dispose();
      hairTex?.dispose();
      eyeTexL?.dispose();
      eyeTexR?.dispose();
      cleanupMeshes();
    },
  };
}

// ============================================================================
// 2. ELDER DRAGON (44 Bones, 3D Osteoderms, Subdivided Backlit Wings & Fire)
// ============================================================================

function buildDragon(initial: AppearanceConfig, anisotropy: number): RigInstance {
  const group = new THREE.Group();
  const { root, list, map: b, idx } = createBoneTree([
    { name: 'root', pos: [0, 1.15, -0.15] },
    { name: 'spine1', parent: 'root', pos: [0, 0.05, 0.45] },
    { name: 'chest', parent: 'spine1', pos: [0, 0.08, 0.52] },
    { name: 'neck1', parent: 'chest', pos: [0, 0.22, 0.42] },
    { name: 'neck2', parent: 'neck1', pos: [0, 0.32, 0.34] },
    { name: 'neck3', parent: 'neck2', pos: [0, 0.26, 0.34] },
    { name: 'head', parent: 'neck3', pos: [0, 0.06, 0.28] },
    { name: 'jaw', parent: 'head', pos: [0, -0.055, 0.1] },
    // 7-bone Armored Whip Tail
    { name: 'tail1', parent: 'root', pos: [0, -0.02, -0.58] },
    { name: 'tail2', parent: 'tail1', pos: [0, -0.06, -0.45] },
    { name: 'tail3', parent: 'tail2', pos: [0, -0.06, -0.44] },
    { name: 'tail4', parent: 'tail3', pos: [0, -0.04, -0.42] },
    { name: 'tail5', parent: 'tail4', pos: [0, 0.01, -0.40] },
    { name: 'tail6', parent: 'tail5', pos: [0, 0.04, -0.36] },
    { name: 'tail7', parent: 'tail6', pos: [0, 0.05, -0.32] },
    // Left Wing
    { name: 'wShL', parent: 'chest', pos: [0.34, 0.28, 0.04] },
    { name: 'wElbL', parent: 'wShL', pos: [0.68, 0.45, -0.18] },
    { name: 'wWriL', parent: 'wElbL', pos: [0.86, 0.54, 0.16] },
    { name: 'wF1L', parent: 'wWriL', pos: [1.05, 0.22, 0.20] },
    { name: 'wF2L', parent: 'wWriL', pos: [0.85, -0.30, -0.52] },
    { name: 'wF3L', parent: 'wWriL', pos: [0.30, -0.58, -1.04] },
    { name: 'wF4L', parent: 'wWriL', pos: [-0.25, -0.68, -1.25] },
    // Right Wing
    { name: 'wShR', parent: 'chest', pos: [-0.34, 0.28, 0.04] },
    { name: 'wElbR', parent: 'wShR', pos: [-0.68, 0.45, -0.18] },
    { name: 'wWriR', parent: 'wElbR', pos: [-0.86, 0.54, 0.16] },
    { name: 'wF1R', parent: 'wWriR', pos: [-1.05, 0.22, 0.20] },
    { name: 'wF2R', parent: 'wWriR', pos: [-0.85, -0.30, -0.52] },
    { name: 'wF3R', parent: 'wWriR', pos: [-0.30, -0.58, -1.04] },
    { name: 'wF4R', parent: 'wWriR', pos: [0.25, -0.68, -1.25] },
    // Legs
    { name: 'flUpper', parent: 'chest', pos: [0.36, -0.12, 0.12] },
    { name: 'flLower', parent: 'flUpper', pos: [0.04, -0.52, -0.04] },
    { name: 'flPaw', parent: 'flLower', pos: [0, -0.52, 0.08] },
    { name: 'frUpper', parent: 'chest', pos: [-0.36, -0.12, 0.12] },
    { name: 'frLower', parent: 'frUpper', pos: [-0.04, -0.52, -0.04] },
    { name: 'frPaw', parent: 'frLower', pos: [0, -0.52, 0.08] },
    { name: 'blThigh', parent: 'root', pos: [0.34, -0.05, -0.38] },
    { name: 'blCalf', parent: 'blThigh', pos: [0.02, -0.45, -0.18] },
    { name: 'blHock', parent: 'blCalf', pos: [0, -0.36, -0.08] },
    { name: 'blPaw', parent: 'blHock', pos: [0, -0.22, 0.15] },
    { name: 'brThigh', parent: 'root', pos: [-0.34, -0.05, -0.38] },
    { name: 'brCalf', parent: 'brThigh', pos: [-0.02, -0.45, -0.18] },
    { name: 'brHock', parent: 'brCalf', pos: [0, -0.36, -0.08] },
    { name: 'brPaw', parent: 'brHock', pos: [0, -0.22, 0.15] },
    { name: 'mawFire', parent: 'head', pos: [0, -0.03, 0.72] },
  ]);

  group.add(root);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);

  const scaleMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.40,
    metalness: 0.28,
    clearcoat: 0.36,
    normalScale: new THREE.Vector2(1.65, 1.65),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0,
  });
  const bellyMat = new THREE.MeshPhysicalMaterial({ color: initial.secondaryColor, roughness: 0.56, metalness: 0.12 });
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.54,
    metalness: 0.05,
    sheen: 0.48,
    side: THREE.DoubleSide,
    normalScale: new THREE.Vector2(1.25, 1.25),
  });
  const wingSSS = applyWingTranslucency(wingMat, initial.glowColor, 0.44);

  const hornMat = new THREE.MeshPhysicalMaterial({ color: initial.accentColor, roughness: 0.35, metalness: 0.18, clearcoat: 0.32 });
  const steelArmorMat = new THREE.MeshStandardMaterial({ color: '#4c525e', roughness: 0.26, metalness: 0.90 });
  const jawInnerMat = new THREE.MeshStandardMaterial({ color: '#7a1c1c', emissive: new THREE.Color(initial.glowColor), emissiveIntensity: 0.5, roughness: 0.3 });
  const eyeMatL = new THREE.MeshPhysicalMaterial({ color: '#ffffff', emissive: new THREE.Color(initial.eyeColor), emissiveIntensity: 0.9, roughness: 0.04, clearcoat: 1 });
  const eyeMatR = new THREE.MeshPhysicalMaterial({ color: '#ffffff', emissive: new THREE.Color(initial.eyeColor), emissiveIntensity: 0.9, roughness: 0.04, clearcoat: 1 });

  const addSkinned = (geom: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.SkinnedMesh(geom, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.bind(skeleton);
    group.add(m);
    return m;
  };

  // High-Density 20-Ring Sculpted Osteoderm Dragon Body (32 radial segs + 3D vertex scale displacement!)
  addSkinned(
    buildSculptedLoft(
      [
        { p: [0, 1.07, -3.15], rx: 0.020, ry: 0.026, w: [[idx.tail7, 1]], profile: 'dragonArmor', ridge: 0.025 },
        { p: [0, 1.04, -2.78], rx: 0.046, ry: 0.056, w: [[idx.tail6, 0.45], [idx.tail7, 0.55]], profile: 'dragonArmor', ridge: 0.045, scaleDisp: 0.006 },
        { p: [0, 1.00, -2.42], rx: 0.074, ry: 0.088, w: [[idx.tail5, 0.45], [idx.tail6, 0.55]], profile: 'dragonArmor', ridge: 0.055, scaleDisp: 0.008 },
        { p: [0, 0.99, -2.02], rx: 0.108, ry: 0.122, w: [[idx.tail4, 0.45], [idx.tail5, 0.55]], profile: 'dragonArmor', ridge: 0.065, scaleDisp: 0.011 },
        { p: [0, 1.02, -1.60], rx: 0.150, ry: 0.166, w: [[idx.tail3, 0.5], [idx.tail4, 0.5]], profile: 'dragonArmor', ridge: 0.075, scaleDisp: 0.014 },
        { p: [0, 1.07, -1.16], rx: 0.202, ry: 0.214, w: [[idx.tail2, 0.5], [idx.tail3, 0.5]], profile: 'dragonArmor', ridge: 0.085, scaleDisp: 0.016 },
        { p: [0, 1.13, -0.72], rx: 0.258, ry: 0.272, w: [[idx.root, 0.35], [idx.tail1, 0.65]], profile: 'dragonArmor', ridge: 0.092, scaleDisp: 0.020 },
        { p: [0, 1.16, -0.44], rx: 0.312, ry: 0.320, w: [[idx.root, 0.72], [idx.tail1, 0.28]], profile: 'dragonArmor', ridge: 0.100, scaleDisp: 0.022 },
        { p: [0, 1.16, -0.16], rx: 0.328, ry: 0.332, w: [[idx.root, 0.82], [idx.spine1, 0.18]], profile: 'dragonArmor', ridge: 0.105, scaleDisp: 0.024 },
        { p: [0, 1.19, 0.10], rx: 0.282, ry: 0.315, w: [[idx.root, 0.35], [idx.spine1, 0.65]], profile: 'dragonArmor', ridge: 0.108, scaleDisp: 0.022 },
        { p: [0, 1.22, 0.36], rx: 0.286, ry: 0.334, w: [[idx.spine1, 0.55], [idx.chest, 0.45]], profile: 'dragonArmor', ridge: 0.115, scaleDisp: 0.024 },
        { p: [0, 1.27, 0.62], rx: 0.388, ry: 0.436, w: [[idx.spine1, 0.22], [idx.chest, 0.78]], profile: 'dragonArmor', ridge: 0.128, scaleDisp: 0.028 },
        { p: [0, 1.31, 0.88], rx: 0.432, ry: 0.468, w: [[idx.chest, 0.90], [idx.neck1, 0.10]], profile: 'dragonArmor', ridge: 0.132, scaleDisp: 0.028 },
        { p: [0, 1.38, 1.10], rx: 0.320, ry: 0.365, w: [[idx.chest, 0.58], [idx.neck1, 0.42]], profile: 'dragonArmor', ridge: 0.112, scaleDisp: 0.022 },
        { p: [0, 1.48, 1.28], rx: 0.236, ry: 0.278, w: [[idx.chest, 0.25], [idx.neck1, 0.75]], profile: 'dragonArmor', ridge: 0.095, scaleDisp: 0.018 },
        { p: [0, 1.66, 1.48], rx: 0.194, ry: 0.228, w: [[idx.neck1, 0.52], [idx.neck2, 0.48]], profile: 'dragonArmor', ridge: 0.082, scaleDisp: 0.016 },
        { p: [0, 1.84, 1.68], rx: 0.174, ry: 0.204, w: [[idx.neck2, 0.65], [idx.neck3, 0.35]], profile: 'dragonArmor', ridge: 0.075, scaleDisp: 0.014 },
        { p: [0, 1.99, 1.88], rx: 0.160, ry: 0.188, w: [[idx.neck2, 0.28], [idx.neck3, 0.72]], profile: 'dragonArmor', ridge: 0.068, scaleDisp: 0.012 },
        { p: [0, 2.08, 2.12], rx: 0.168, ry: 0.175, w: [[idx.neck3, 0.25], [idx.head, 0.75]], profile: 'dragonArmor', ridge: 0.052, scaleDisp: 0.010 },
      ],
      32,
      [1, 0, 0]
    ),
    scaleMat
  );

  // Overlapping Bevelled Ventral Belly Scute Plates
  const scuteShape = new THREE.Shape();
  scuteShape.moveTo(-0.22, 0);
  scuteShape.lineTo(0.22, 0);
  scuteShape.lineTo(0.16, 0.15);
  scuteShape.lineTo(-0.16, 0.15);
  scuteShape.closePath();
  const scuteGeo = new THREE.ExtrudeGeometry(scuteShape, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 2 });
  scuteGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 6; i++) {
    const sc = new THREE.Mesh(scuteGeo, bellyMat);
    const s = 1.0 - Math.abs(i - 2.5) * 0.12;
    sc.scale.set(s * 1.06, 1, s);
    sc.position.set(0, -0.34 + Math.abs(i - 2.5) * 0.02, -0.18 + i * 0.16);
    sc.rotation.x = 0.14;
    (i < 3 ? b.spine1 : b.chest).add(sc);
  }
  for (const nb of [b.neck1, b.neck2, b.neck3]) {
    const nsc = new THREE.Mesh(scuteGeo, bellyMat);
    nsc.scale.set(0.54, 0.8, 0.74);
    nsc.position.set(0, -0.155, 0.02);
    nsc.rotation.x = -0.6;
    nb.add(nsc);
  }

  // Swept Obsidian Blade Dorsal Spines
  const spineMeshes: THREE.Mesh[] = [];
  const addBlade = (parent: THREE.Bone, y: number, z: number, h: number, len: number) => {
    const sp = new THREE.Mesh(buildBladeSpine(h, len, 0.020), hornMat);
    sp.position.set(0, y, z);
    sp.castShadow = true;
    parent.add(sp);
    spineMeshes.push(sp);
  };
  addBlade(b.neck3, 0.18, 0.02, 0.24, 0.22);
  addBlade(b.neck2, 0.21, 0, 0.30, 0.26);
  addBlade(b.neck1, 0.27, 0, 0.36, 0.28);
  addBlade(b.chest, 0.47, 0.16, 0.44, 0.32);
  addBlade(b.chest, 0.43, -0.18, 0.40, 0.30);
  addBlade(b.spine1, 0.35, 0.02, 0.36, 0.28);
  addBlade(b.root, 0.32, -0.08, 0.30, 0.25);
  addBlade(b.tail1, 0.24, -0.06, 0.24, 0.22);
  addBlade(b.tail2, 0.19, -0.06, 0.20, 0.20);
  addBlade(b.tail3, 0.14, -0.06, 0.17, 0.18);
  addBlade(b.tail4, 0.10, -0.06, 0.14, 0.16);
  addBlade(b.tail5, 0.07, -0.06, 0.11, 0.14);

  // 4 Customizable Tail Weapon Variants
  const tailWeapons: THREE.Group[] = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  const spadeShape = new THREE.Shape();
  spadeShape.moveTo(0, 0);
  spadeShape.lineTo(0.28, -0.16);
  spadeShape.lineTo(0.14, -0.34);
  spadeShape.lineTo(0, -0.68);
  spadeShape.lineTo(-0.14, -0.34);
  spadeShape.lineTo(-0.28, -0.16);
  spadeShape.closePath();
  const spadeGeo = new THREE.ExtrudeGeometry(spadeShape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 });
  spadeGeo.rotateX(Math.PI / 2);
  tailWeapons[0].add(new THREE.Mesh(spadeGeo, bellyMat));

  const maceCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), hornMat);
  maceCore.scale.set(1.1, 0.85, 1.5);
  maceCore.position.set(0, 0, -0.22);
  tailWeapons[1].add(maceCore);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ms = new THREE.Mesh(buildTalonClaw(0.22, 0.028), hornMat);
    ms.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.10, -0.24);
    ms.rotation.set(0, Math.cos(a) * 1.2, a - Math.PI / 2);
    tailWeapons[1].add(ms);
  }
  const scythe = new THREE.Mesh(buildBladeSpine(0.62, 0.28, 0.025), hornMat);
  scythe.rotation.x = -Math.PI / 2;
  scythe.position.set(0, 0, -0.05);
  tailWeapons[2].add(scythe);

  const fUp = new THREE.Mesh(buildBladeSpine(0.32, 0.45, 0.018), bellyMat);
  fUp.position.set(0, 0.02, -0.2);
  const fDn = new THREE.Mesh(buildBladeSpine(0.24, 0.42, 0.018), bellyMat);
  fDn.rotation.x = Math.PI;
  fDn.position.set(0, -0.02, -0.2);
  tailWeapons[3].add(fUp, fDn);
  tailWeapons.forEach((tw) => b.tail7.add(tw));

  // Sculpted Predatory Elder Dragon Head + 4 Ringed Keratin Horn Sets
  const head = b.head;
  const { upperGroup, jawGroup } = createSculptedDragonHead(scaleMat, hornMat, jawInnerMat);
  head.add(upperGroup);
  b.jaw.add(jawGroup);

  for (const side of [-1, 1]) {
    const eye = makeEyeMesh(0.042, side > 0 ? eyeMatL : eyeMatR);
    eye.position.set(side * 0.155, 0.072, 0.23);
    eye.rotation.y = side * 0.45;
    upperGroup.add(eye);
  }

  const hornGroup = new THREE.Group();
  upperGroup.add(hornGroup);
  const hornVariants: THREE.Group[] = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  for (const side of [-1, 1]) {
    hornVariants[0].add(
      new THREE.Mesh(
        buildRingedHorn(
          [
            [side * 0.14, 0.15, -0.02],
            [side * 0.28, 0.34, -0.35],
            [side * 0.38, 0.44, -0.78],
            [side * 0.26, 0.64, -1.08],
          ],
          0.058,
          0.008,
          12,
          24,
          20
        ),
        hornMat
      )
    );
    hornVariants[0].add(
      new THREE.Mesh(
        buildRingedHorn(
          [
            [side * 0.18, 0.06, -0.08],
            [side * 0.32, 0.08, -0.34],
            [side * 0.38, 0.14, -0.58],
          ],
          0.036,
          0.006,
          9,
          14,
          12
        ),
        hornMat
      )
    );
    for (let k = 0; k < 3; k++) {
      hornVariants[1].add(
        new THREE.Mesh(
          buildRingedHorn(
            [
              [side * (0.10 + k * 0.05), 0.17 - k * 0.03, 0.02 - k * 0.06],
              [side * (0.18 + k * 0.10), 0.42 - k * 0.06, -0.25 - k * 0.05],
              [side * (0.22 + k * 0.14), 0.72 - k * 0.12, -0.58 - k * 0.06],
            ],
            0.044 - k * 0.007,
            0.006,
            10,
            18,
            16
          ),
          hornMat
        )
      );
    }
    hornVariants[2].add(
      new THREE.Mesh(
        buildRingedHorn(
          [
            [side * 0.15, 0.16, 0.0],
            [side * 0.38, 0.28, -0.28],
            [side * 0.46, 0.10, -0.08],
            [side * 0.34, 0.12, 0.32],
          ],
          0.062,
          0.01,
          12,
          24,
          22
        ),
        hornMat
      )
    );
    for (let k = 0; k < 4; k++) {
      const fr = new THREE.Mesh(buildBladeSpine(0.45 - k * 0.05, 0.16, 0.02), hornMat);
      fr.position.set(side * (0.08 + k * 0.06), 0.16 - k * 0.03, -0.06 - k * 0.04);
      fr.rotation.set(-0.65, 0, -side * (0.2 + k * 0.25));
      hornVariants[3].add(fr);
    }
  }
  hornVariants.forEach((hv) => hornGroup.add(hv));

  // Sleek Contoured Forged Dragon War-Barding (Curved Steel Ribs hugging chest & snout — ZERO boxes/cones!)
  const dragonArmorGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const chestBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.43 - i * 0.03, 0.40 - i * 0.03, 0.12, 22, 1, true, Math.PI * 0.62, Math.PI * 0.76),
      steelArmorMat
    );
    chestBand.rotation.x = Math.PI / 2 - 0.15;
    chestBand.position.set(0, -0.02 + i * 0.04, 0.18 - i * 0.20);
    chestBand.castShadow = true;
    dragonArmorGroup.add(chestBand);
  }
  b.chest.add(dragonArmorGroup);

  const chamfronGroup = new THREE.Group();
  const snoutCrest = new THREE.Mesh(
    buildRingedHorn(
      [
        [0, 0.19, 0.02],
        [0, 0.155, 0.26],
        [0, 0.115, 0.56],
        [0, 0.082, 0.78],
      ],
      0.062,
      0.026,
      10,
      14,
      12
    ),
    steelArmorMat
  );
  snoutCrest.scale.set(1.35, 0.45, 1);
  chamfronGroup.add(snoutCrest);
  upperGroup.add(chamfronGroup);

  // Articulated Dragon Wings with HIGH-SUBDIVISION Catenary Backlit Skinned Membranes!
  const wingSpurs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const s = side > 0 ? 'L' : 'R';
    const sh = idx[`wSh${s}`];
    const el = idx[`wElb${s}`];
    const wr = idx[`wWri${s}`];
    const f1 = idx[`wF1${s}`];
    const f2 = idx[`wF2${s}`];
    const f3 = idx[`wF3${s}`];
    const f4 = idx[`wF4${s}`];

    const pSh: [number, number, number] = [side * 0.34, 1.56, 0.86];
    const pEl: [number, number, number] = [side * 1.02, 2.01, 0.68];
    const pWr: [number, number, number] = [side * 1.88, 2.55, 0.84];
    const pF1: [number, number, number] = [side * 2.93, 2.77, 1.04];
    const pF2: [number, number, number] = [side * 2.73, 2.25, 0.32];
    const pF3: [number, number, number] = [side * 2.18, 1.97, -0.20];
    const pF4: [number, number, number] = [side * 1.63, 1.87, -0.41];
    const pFlA: [number, number, number] = [side * 0.34, 1.24, 0.44];
    const pFlB: [number, number, number] = [side * 0.28, 1.15, -0.35];

    // Muscular wing arm bone spars
    addSkinned(
      makeSkinnedLimb([
        { p: pSh, rx: 0.115, ry: 0.11, b0: idx.chest, b1: sh, blend: 0.65 },
        { p: pEl, rx: 0.068, ry: 0.072, b0: sh, b1: el, blend: 0.55 },
        { p: pWr, rx: 0.052, ry: 0.054, b0: el, b1: wr, blend: 0.55 },
        { p: pF1, rx: 0.018, ry: 0.02, b0: wr, b1: f1, blend: 0.78 },
      ], 12, [0, 0, 1]),
      scaleMat
    );
    for (const [tipP, fi] of [[pF2, f2], [pF3, f3], [pF4, f4]] as [[number, number, number], number][]) {
      addSkinned(
        makeSkinnedLimb([
          { p: pWr, rx: 0.032, ry: 0.032, b0: wr },
          { p: tipP, rx: 0.012, ry: 0.012, b0: wr, b1: fi, blend: 0.82 },
        ], 8, [0, 0, 1]),
        scaleMat
      );
    }

    const thumbClaw = new THREE.Mesh(buildTalonClaw(0.32, 0.034), hornMat);
    thumbClaw.position.set(0, 0.04, 0.05);
    thumbClaw.rotation.set(-0.65, side * 0.2, 0);
    b[`wWri${s}`].add(thumbClaw);

    const eSpur = new THREE.Mesh(buildBladeSpine(0.35, 0.18, 0.02), hornMat);
    eSpur.rotation.set(0.5, 0, -side * 0.8);
    b[`wElb${s}`].add(eSpur);
    wingSpurs.push(eSpur);

    // High-Subdivision Catenary Skinned Membrane (~1,000+ smooth triangles per wing!)
    const memGeo = buildSubdividedWingMembrane(side, {
      sh: { p: pSh, u: 0.0, v: 1.0, w: [[idx.chest, 0.4], [sh, 0.6]] },
      el: { p: pEl, u: 0.32, v: 1.0, w: [[sh, 0.4], [el, 0.6]] },
      wr: { p: pWr, u: 0.64, v: 1.0, w: [[el, 0.3], [wr, 0.7]] },
      f1: { p: pF1, u: 1.0, v: 0.94, w: [[f1, 1.0]] },
      f2: { p: pF2, u: 0.92, v: 0.52, w: [[f2, 1.0]] },
      f3: { p: pF3, u: 0.72, v: 0.18, w: [[f3, 1.0]] },
      f4: { p: pF4, u: 0.46, v: 0.06, w: [[f4, 1.0]] },
      flA: { p: pFlA, u: 0.06, v: 0.48, w: [[idx.spine1, 0.6], [idx.chest, 0.4]] },
      flB: { p: pFlB, u: 0.02, v: 0.05, w: [[idx.root, 0.7], [idx.spine1, 0.3]] },
    });
    addSkinned(memGeo, wingMat);
  }

  // 4 Muscular Clawed Dragon Legs grounded at y = 0
  const talonGeo = buildTalonClaw(0.24, 0.032);
  for (const side of [-1, 1]) {
    const s = side > 0 ? 'l' : 'r';
    const fx = side * 0.36;
    addSkinned(
      makeSkinnedLimb([
        { p: [fx, 1.16, 0.94], rx: 0.16, ry: 0.19, b0: idx.chest, b1: idx[`f${s}Upper`], blend: 0.65 },
        { p: [fx + side * 0.04, 0.64, 0.90], rx: 0.105, ry: 0.12, b0: idx[`f${s}Upper`], b1: idx[`f${s}Lower`], blend: 0.5 },
        { p: [fx + side * 0.04, 0.14, 0.98], rx: 0.08, ry: 0.085, b0: idx[`f${s}Lower`], b1: idx[`f${s}Paw`], blend: 0.5 },
        { p: [fx + side * 0.04, 0.055, 1.12], rx: 0.10, ry: 0.055, b0: idx[`f${s}Paw`] },
      ], 16, [1, 0, 0], 'dragonArmor'),
      scaleMat
    );

    const bx = side * 0.34;
    addSkinned(
      makeSkinnedLimb([
        { p: [bx, 1.10, -0.53], rx: 0.19, ry: 0.25, b0: idx.root, b1: idx[`b${s}Thigh`], blend: 0.65 },
        { p: [bx + side * 0.02, 0.65, -0.71], rx: 0.13, ry: 0.15, b0: idx[`b${s}Thigh`], b1: idx[`b${s}Calf`], blend: 0.5 },
        { p: [bx + side * 0.02, 0.29, -0.79], rx: 0.082, ry: 0.095, b0: idx[`b${s}Calf`], b1: idx[`b${s}Hock`], blend: 0.55 },
        { p: [bx + side * 0.02, 0.065, -0.64], rx: 0.10, ry: 0.058, b0: idx[`b${s}Paw`] },
      ], 16, [1, 0, 0], 'dragonArmor'),
      scaleMat
    );

    for (const pawBone of [b[`f${s}Paw`], b[`b${s}Paw`]]) {
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(talonGeo, hornMat);
        claw.position.set(c * 0.072, -0.02, 0.12);
        claw.rotation.y = c * 0.26;
        claw.castShadow = true;
        pawBone.add(claw);
      }
      const dew = new THREE.Mesh(talonGeo, hornMat);
      dew.scale.setScalar(0.7);
      dew.position.set(0, 0.02, -0.06);
      dew.rotation.y = Math.PI;
      pawBone.add(dew);
    }
  }

  // Zero-GC Volumetric Fire Breath Particle System
  const FIRE_N = 120;
  const firePos = new Float32Array(FIRE_N * 3);
  const fireCol = new Float32Array(FIRE_N * 3);
  const fireVel = new Float32Array(FIRE_N * 3);
  const fireLife = new Float32Array(FIRE_N);
  const fireGeo = new THREE.BufferGeometry();
  fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
  fireGeo.setAttribute('color', new THREE.BufferAttribute(fireCol, 3));
  const fireMat = new THREE.PointsMaterial({
    size: 0.42,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const firePoints = new THREE.Points(fireGeo, fireMat);
  firePoints.visible = false;
  firePoints.frustumCulled = false;
  group.add(firePoints);

  const emberCore = new THREE.Color('#fff7cc');
  const emberMid = new THREE.Color('#ff6a14');
  const emberEdge = new THREE.Color('#8f1408');
  const tmpCol = new THREE.Color();

  let scaleTex: PBRTextureSet | null = null;
  let wingTex: PBRTextureSet | null = null;
  let eyeTexL: THREE.CanvasTexture | null = null;
  let eyeTexR: THREE.CanvasTexture | null = null;

  const texKeys = { scale: '', wing: '', eyeL: '', eyeR: '' };

  const applyAppearance = (cfg: AppearanceConfig, aniso: number) => {
    const pat = cfg.gearVariant === 3 ? 'magma' : cfg.pattern;
    // Repaint a canvas set only when its own inputs change; scale or morph sliders reuse it.
    const eyeR = cfg.heterochromia ? cfg.eyeColorR : cfg.eyeColor;
    if (changedKey(texKeys, 'scale', cfg.primaryColor, cfg.secondaryColor, cfg.glowColor, pat, aniso) || !scaleTex) {
      scaleTex?.dispose();
      scaleTex = createDragonScaleTextures(cfg.primaryColor, cfg.secondaryColor, cfg.glowColor, pat, aniso);
    }
    if (changedKey(texKeys, 'wing', cfg.secondaryColor, cfg.primaryColor, aniso) || !wingTex) {
      wingTex?.dispose();
      wingTex = createWingMembraneTextures(cfg.secondaryColor, cfg.primaryColor, aniso);
    }
    if (changedKey(texKeys, 'eyeL', cfg.eyeColor, aniso) || !eyeTexL) {
      eyeTexL?.dispose();
      eyeTexL = createEyeTexture(cfg.eyeColor, true, aniso);
    }
    if (changedKey(texKeys, 'eyeR', eyeR, aniso) || !eyeTexR) {
      eyeTexR?.dispose();
      eyeTexR = createEyeTexture(eyeR, true, aniso);
    }

    const fp = finishProps(cfg.finish);
    const isObs = pat === 'obsidian';
    const isMag = pat === 'magma';
    scaleMat.map = scaleTex.map;
    scaleMat.normalMap = scaleTex.normalMap;
    scaleMat.emissiveMap = scaleTex.emissiveMap ?? null;
    scaleMat.emissive.set(isMag ? cfg.glowColor : '#000000');
    scaleMat.emissiveIntensity = isMag ? 0.65 + cfg.glowIntensity * 0.9 : 0;
    scaleMat.roughness = isObs ? Math.min(fp.roughness, 0.30) : fp.roughness;
    scaleMat.metalness = isObs ? Math.max(fp.metalness, 0.56) : fp.metalness;
    scaleMat.clearcoat = isObs ? 0.65 : fp.clearcoat;
    scaleMat.needsUpdate = true;

    bellyMat.color.set(cfg.secondaryColor);
    wingMat.map = wingTex.map;
    wingMat.normalMap = wingTex.normalMap;
    wingMat.needsUpdate = true;
    wingSSS.setColor(cfg.glowColor);

    hornMat.color.set(cfg.accentColor);
    jawInnerMat.emissive.set(cfg.glowColor);
    jawInnerMat.emissiveIntensity = 0.25 + cfg.glowIntensity * 0.65;

    eyeMatL.map = eyeTexL; eyeMatL.emissive.set(cfg.eyeColor); eyeMatL.needsUpdate = true;
    eyeMatR.map = eyeTexR; eyeMatR.emissive.set(cfg.heterochromia ? cfg.eyeColorR : cfg.eyeColor); eyeMatR.needsUpdate = true;

    emberMid.set(cfg.glowColor);
    emberEdge.set(cfg.glowColor).multiplyScalar(0.4);

    hornVariants.forEach((hv, i) => { hv.visible = i === cfg.styleVariant; });
    tailWeapons.forEach((tw, i) => { tw.visible = i === cfg.secondaryVariant; });

    dragonArmorGroup.visible = cfg.gearVariant === 1;
    chamfronGroup.visible = cfg.gearVariant === 1;
    wingSpurs.forEach((sp) => { sp.visible = cfg.gearVariant === 1 || cfg.gearVariant === 2; });

    const fm = cfg.faceMorphs;
    upperGroup.scale.set(1 + fm.jawWidth * 0.24, 1 + fm.jawWidth * 0.14, 1 + fm.noseSize * 0.26);
    jawGroup.scale.set(1 + fm.jawWidth * 0.24, 1 + fm.jawWidth * 0.16, 1 + fm.noseSize * 0.26);
    hornGroup.scale.setScalar(1 + fm.browRidge * 0.35);
    const spScale = 1 + fm.cheekbones * 0.38;
    spineMeshes.forEach((sm) => sm.scale.set(1, spScale, 1));
  };

  applyAppearance(initial, anisotropy);
  const skeletonHelper = new THREE.SkeletonHelper(root);
  skeletonHelper.visible = false;

  let firePhase = 0;

  const update = (t: number, dt: number, animId: string, cfg: AppearanceConfig) => {
    list.forEach((bn) => bn.rotation.set(0, 0, 0));
    b.root.position.set(0, 1.15, -0.15);
    group.scale.setScalar(cfg.scale);

    b.spine1.scale.set(cfg.build, cfg.build, 1);
    b.chest.scale.set(cfg.shoulderWidth, 1, 1);
    b.wShL.scale.setScalar(cfg.featureScale);
    b.wShR.scale.setScalar(cfg.featureScale);

    if (scaleMat.emissiveMap) {
      scaleMat.emissiveIntensity = (0.65 + cfg.glowIntensity * 0.9) * (0.85 + 0.25 * Math.sin(t * 2.4));
    }

    const tailSweep = (amp: number, freq: number) => {
      [b.tail1, b.tail2, b.tail3, b.tail4, b.tail5, b.tail6, b.tail7].forEach((tb, i) => {
        tb.rotation.y = Math.sin(t * freq - i * 0.45) * amp;
        tb.rotation.x = Math.cos(t * freq * 0.65 - i * 0.35) * amp * 0.28;
      });
    };

    const setWings = (flap: number, fold: number, sweep: number) => {
      b.wShL.rotation.set(sweep, -fold * 0.45, flap);
      b.wShR.rotation.set(sweep, fold * 0.45, -flap);
      b.wElbL.rotation.set(0, -fold * 0.35, -flap * 0.45 - fold * 0.4);
      b.wElbR.rotation.set(0, fold * 0.35, flap * 0.45 + fold * 0.4);
      b.wWriL.rotation.set(0, 0, flap * 0.35 - fold * 0.25);
      b.wWriR.rotation.set(0, 0, -flap * 0.35 + fold * 0.25);
    };

    if (animId === 'idle') {
      const br = Math.sin(t * 1.9);
      b.root.position.y = 1.15 + br * 0.032;
      b.neck1.rotation.x = br * 0.05;
      b.neck2.rotation.y = Math.sin(t * 0.65) * 0.14;
      b.head.rotation.y = Math.sin(t * 0.65) * 0.18;
      b.jaw.rotation.x = 0.08 + Math.max(0, br) * 0.09;
      setWings(-0.18 + br * 0.07, 0.48, -0.1);
      tailSweep(0.16, 1.8);
    } else if (animId === 'walk') {
      const s = t * 3.2;
      b.root.position.y = 1.14 + Math.abs(Math.cos(s)) * 0.055;
      b.spine1.rotation.y = Math.sin(s) * 0.1;
      b.neck1.rotation.y = -Math.sin(s) * 0.12;
      b.neck2.rotation.x = 0.12 + Math.sin(s * 2) * 0.05;
      b.flUpper.rotation.x = Math.sin(s) * 0.46;
      b.flLower.rotation.x = -Math.max(0, -Math.cos(s)) * 0.5;
      b.frUpper.rotation.x = Math.sin(s + Math.PI) * 0.46;
      b.frLower.rotation.x = -Math.max(0, -Math.cos(s + Math.PI)) * 0.5;
      b.blThigh.rotation.x = Math.sin(s + Math.PI) * 0.46;
      b.blCalf.rotation.x = Math.max(0, Math.cos(s + Math.PI)) * 0.46;
      b.brThigh.rotation.x = Math.sin(s) * 0.46;
      b.brCalf.rotation.x = Math.max(0, Math.cos(s)) * 0.46;
      setWings(-0.16 + Math.sin(s * 2) * 0.08, 0.58, -0.15);
      tailSweep(0.22, 2.3);
    } else if (animId === 'fly') {
      const s = t * 4.2;
      const flap = Math.sin(s);
      const lag = Math.sin(s - 0.65);
      b.root.position.y = 1.92 - flap * 0.24;
      b.root.rotation.x = -0.12 + lag * 0.08;
      b.neck1.rotation.x = 0.16;
      b.neck2.rotation.x = 0.12;
      b.head.rotation.x = -0.22;
      b.wShL.rotation.set(0.12, -0.15, flap * 0.75 + 0.08);
      b.wShR.rotation.set(0.12, 0.15, -flap * 0.75 - 0.08);
      b.wElbL.rotation.set(0, 0, lag * 0.48 - 0.12);
      b.wElbR.rotation.set(0, 0, -lag * 0.48 + 0.12);
      b.wWriL.rotation.set(0, 0, lag * 0.38);
      b.wWriR.rotation.set(0, 0, -lag * 0.38);
      b.flUpper.rotation.x = 0.72;
      b.flLower.rotation.x = -1.1;
      b.frUpper.rotation.x = 0.72;
      b.frLower.rotation.x = -1.1;
      b.blThigh.rotation.x = 0.65;
      b.blCalf.rotation.x = 0.55;
      b.brThigh.rotation.x = 0.65;
      b.brCalf.rotation.x = 0.55;
      tailSweep(0.15, 2.8);
    } else if (animId === 'glide') {
      const w = Math.sin(t * 1.4);
      b.root.position.y = 1.98 + w * 0.14;
      b.root.rotation.z = Math.sin(t * 0.9) * 0.16;
      b.root.rotation.x = 0.06;
      b.neck1.rotation.x = 0.22;
      b.head.rotation.x = -0.18;
      setWings(0.14 + w * 0.09, 0.02, 0.05);
      b.flUpper.rotation.x = 0.82;
      b.flLower.rotation.x = -1.2;
      b.frUpper.rotation.x = 0.82;
      b.frLower.rotation.x = -1.2;
      b.blThigh.rotation.x = 0.78;
      b.brThigh.rotation.x = 0.78;
      tailSweep(0.18, 1.9);
    } else if (animId === 'roar') {
      const p = (t * 0.65) % 1;
      const blast = p > 0.2 && p < 0.82 ? Math.sin(((p - 0.2) / 0.62) * Math.PI) : 0;
      b.root.position.y = 1.24 + blast * 0.18;
      b.root.rotation.x = -0.14 - blast * 0.28;
      b.spine1.rotation.x = -blast * 0.16;
      b.neck1.rotation.x = -0.12 - blast * 0.24;
      b.neck2.rotation.x = 0.16 + blast * 0.14;
      b.head.rotation.x = -0.08 - blast * 0.18;
      b.jaw.rotation.x = 0.12 + blast * 0.72;
      setWings(0.36 + blast * 0.36, 0.08 - blast * 0.1, -0.22);
      b.flUpper.rotation.x = 0.25 + blast * 0.28;
      b.frUpper.rotation.x = 0.25 + blast * 0.28;
      tailSweep(0.24, 3.2);

      firePoints.visible = true;
      group.updateMatrixWorld(true);
      b.mawFire.getWorldPosition(_worldPos);
      group.worldToLocal(_worldPos);
      b.head.getWorldDirection(_worldDir);
      _worldDir.normalize();

      firePhase += dt;
      for (let i = 0; i < FIRE_N; i++) {
        fireLife[i] -= dt * 1.6;
        if (fireLife[i] <= 0) {
          if (blast > 0.2) {
            fireLife[i] = 0.55 + ((i * 37) % 100) / 180;
            const spread = 0.34;
            firePos[i * 3] = _worldPos.x;
            firePos[i * 3 + 1] = _worldPos.y;
            firePos[i * 3 + 2] = _worldPos.z;
            fireVel[i * 3] = _worldDir.x * 4.8 + Math.sin(firePhase * 17 + i * 1.9) * spread;
            fireVel[i * 3 + 1] = _worldDir.y * 4.8 + Math.cos(firePhase * 23 + i * 2.7) * spread + 0.18;
            fireVel[i * 3 + 2] = _worldDir.z * 4.8;
          } else {
            firePos[i * 3] = 0;
            firePos[i * 3 + 1] = -50;
            firePos[i * 3 + 2] = 0;
          }
        } else {
          firePos[i * 3] += fireVel[i * 3] * dt;
          firePos[i * 3 + 1] += (fireVel[i * 3 + 1] + 0.75 * dt) * dt;
          firePos[i * 3 + 2] += fireVel[i * 3 + 2] * dt;
          const lifeT = THREE.MathUtils.clamp(fireLife[i], 0, 1);
          if (lifeT > 0.55) tmpCol.copy(emberMid).lerp(emberCore, (lifeT - 0.55) / 0.45);
          else tmpCol.copy(emberEdge).lerp(emberMid, lifeT / 0.55);
          fireCol[i * 3] = tmpCol.r;
          fireCol[i * 3 + 1] = tmpCol.g;
          fireCol[i * 3 + 2] = tmpCol.b;
        }
      }
      fireGeo.attributes.position.needsUpdate = true;
      fireGeo.attributes.color.needsUpdate = true;
      return;
    }
    firePoints.visible = false;
  };

  const cleanupMeshes = collectDisposables(group);
  return {
    group,
    skeleton,
    skeletonHelper,
    bones: b,
    boneCount: list.length,
    update,
    applyAppearance,
    setWireframe: (w) => {
      [scaleMat, bellyMat, wingMat, hornMat, steelArmorMat].forEach((m) => { m.wireframe = w; });
    },
    dispose: () => {
      scaleTex?.dispose();
      wingTex?.dispose();
      eyeTexL?.dispose();
      eyeTexR?.dispose();
      fireGeo.dispose();
      fireMat.dispose();
      cleanupMeshes();
    },
  };
}

// ============================================================================
// 3. VOLUMETRIC SHELL-FUR CAT (28 Bones, 4-Layer Volumetric 3D Fur Silhouette!)
// ============================================================================

function buildCat(initial: AppearanceConfig, anisotropy: number): RigInstance {
  const group = new THREE.Group();
  const { root, list, map: b, idx } = createBoneTree([
    { name: 'root', pos: [0, 0.34, -0.04] },
    { name: 'spine1', parent: 'root', pos: [0, 0.01, 0.14] },
    { name: 'chest', parent: 'spine1', pos: [0, 0.01, 0.16] },
    { name: 'neck', parent: 'chest', pos: [0, 0.06, 0.11] },
    { name: 'head', parent: 'neck', pos: [0, 0.07, 0.07] },
    { name: 'jaw', parent: 'head', pos: [0, -0.032, 0.035] },
    { name: 'earL', parent: 'head', pos: [0.052, 0.056, 0.0] },
    { name: 'earR', parent: 'head', pos: [-0.052, 0.056, 0.0] },
    { name: 'tail1', parent: 'root', pos: [0, 0.02, -0.22] },
    { name: 'tail2', parent: 'tail1', pos: [0, 0.02, -0.11] },
    { name: 'tail3', parent: 'tail2', pos: [0, 0.03, -0.11] },
    { name: 'tail4', parent: 'tail3', pos: [0, 0.04, -0.10] },
    { name: 'tail5', parent: 'tail4', pos: [0, 0.04, -0.09] },
    { name: 'tail6', parent: 'tail5', pos: [0, 0.03, -0.08] },
    { name: 'flUpper', parent: 'chest', pos: [0.072, -0.02, 0.03] },
    { name: 'flLower', parent: 'flUpper', pos: [0, -0.16, -0.01] },
    { name: 'flPaw', parent: 'flLower', pos: [0, -0.15, 0.015] },
    { name: 'frUpper', parent: 'chest', pos: [-0.072, -0.02, 0.03] },
    { name: 'frLower', parent: 'frUpper', pos: [0, -0.16, -0.01] },
    { name: 'frPaw', parent: 'frLower', pos: [0, -0.15, 0.015] },
    { name: 'blThigh', parent: 'root', pos: [0.076, -0.01, -0.16] },
    { name: 'blCalf', parent: 'blThigh', pos: [0, -0.14, -0.04] },
    { name: 'blHock', parent: 'blCalf', pos: [0, -0.11, -0.02] },
    { name: 'blPaw', parent: 'blHock', pos: [0, -0.075, 0.035] },
    { name: 'brThigh', parent: 'root', pos: [-0.076, -0.01, -0.16] },
    { name: 'brCalf', parent: 'brThigh', pos: [0, -0.14, -0.04] },
    { name: 'brHock', parent: 'brCalf', pos: [0, -0.11, -0.02] },
    { name: 'brPaw', parent: 'brHock', pos: [0, -0.075, 0.035] },
  ]);

  group.add(root);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);

  const furMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.84,
    metalness: 0.01,
    sheen: 0.62,
    sheenColor: new THREE.Color('#fff2e2'),
    normalScale: new THREE.Vector2(1.1, 1.1),
    side: THREE.DoubleSide,
  });
  const shellAlphaTex = createFurShellAlphaTexture(1.0, anisotropy);
  const furShellPacks: FurShellPack[] = [];

  const noseMat = new THREE.MeshPhysicalMaterial({ color: initial.accentColor, roughness: 0.22, clearcoat: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#cfa95c', roughness: 0.22, metalness: 0.92 });
  const gemMat = new THREE.MeshStandardMaterial({ color: initial.glowColor, emissive: new THREE.Color(initial.glowColor), emissiveIntensity: 1.0, roughness: 0.15 });
  const eyeMatL = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 });
  const eyeMatR = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 });
  const whiskerMat = new THREE.MeshBasicMaterial({ color: '#f2efe9', transparent: true, opacity: 0.68 });

  const addFurrySkinned = (geom: THREE.BufferGeometry, furLen: number, layers = 4) => {
    const m = new THREE.SkinnedMesh(geom, furMat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.bind(skeleton);
    group.add(m);
    furShellPacks.push(createShellFurForSkinned(geom, skeleton, group, shellAlphaTex, furLen, layers));
    return m;
  };

  // Lithe Feline Body + 4-Shell Volumetric 3D Fur
  addFurrySkinned(
    buildSculptedLoft(
      [
        { p: [0, 0.34, -0.27], rx: 0.064, ry: 0.074, w: [[idx.root, 1]], profile: 'quadTorso' },
        { p: [0, 0.35, -0.17], rx: 0.09, ry: 0.102, w: [[idx.root, 0.9], [idx.spine1, 0.1]], profile: 'quadTorso' },
        { p: [0, 0.34, -0.02], rx: 0.078, ry: 0.09, w: [[idx.root, 0.45], [idx.spine1, 0.55]], profile: 'quadTorso' },
        { p: [0, 0.35, 0.12], rx: 0.09, ry: 0.114, w: [[idx.spine1, 0.45], [idx.chest, 0.55]], profile: 'quadTorso' },
        { p: [0, 0.36, 0.25], rx: 0.092, ry: 0.116, w: [[idx.chest, 0.9], [idx.neck, 0.1]], profile: 'quadTorso' },
        { p: [0, 0.38, 0.33], rx: 0.07, ry: 0.082, w: [[idx.chest, 0.45], [idx.neck, 0.55]], profile: 'quadTorso' },
        { p: [0, 0.43, 0.39], rx: 0.054, ry: 0.062, w: [[idx.neck, 0.75], [idx.head, 0.25]], profile: 'limbMuscle' },
        { p: [0, 0.48, 0.44], rx: 0.056, ry: 0.06, w: [[idx.neck, 0.2], [idx.head, 0.8]], profile: 'limbMuscle' },
      ],
      26,
      [1, 0, 0]
    ),
    0.015,
    4
  );

  // Fluffy Sinuous 6-Bone Tail + Volumetric Shell Fur
  addFurrySkinned(
    buildSculptedLoft(
      [
        { p: [0, 0.36, -0.25], rx: 0.032, ry: 0.032, w: [[idx.root, 0.4], [idx.tail1, 0.6]] },
        { p: [0, 0.38, -0.36], rx: 0.028, ry: 0.028, w: [[idx.tail1, 0.5], [idx.tail2, 0.5]] },
        { p: [0, 0.41, -0.47], rx: 0.027, ry: 0.027, w: [[idx.tail2, 0.4], [idx.tail3, 0.6]] },
        { p: [0, 0.45, -0.57], rx: 0.025, ry: 0.025, w: [[idx.tail3, 0.4], [idx.tail4, 0.6]] },
        { p: [0, 0.49, -0.66], rx: 0.022, ry: 0.022, w: [[idx.tail4, 0.4], [idx.tail5, 0.6]] },
        { p: [0, 0.52, -0.74], rx: 0.017, ry: 0.017, w: [[idx.tail5, 0.35], [idx.tail6, 0.65]] },
        { p: [0, 0.54, -0.80], rx: 0.011, ry: 0.011, w: [[idx.tail6, 1]] },
      ],
      14,
      [1, 0, 0]
    ),
    0.016,
    4
  );

  for (const side of [-1, 1]) {
    const s = side > 0 ? 'l' : 'r';
    const fx = side * 0.072;
    addFurrySkinned(
      makeSkinnedLimb([
        { p: [fx, 0.35, 0.29], rx: 0.044, ry: 0.052, b0: idx.chest, b1: idx[`f${s}Upper`], blend: 0.65 },
        { p: [fx, 0.22, 0.28], rx: 0.031, ry: 0.036, b0: idx[`f${s}Upper`] },
        { p: [fx, 0.16, 0.28], rx: 0.025, ry: 0.027, b0: idx[`f${s}Upper`], b1: idx[`f${s}Lower`], blend: 0.5 },
        { p: [fx, 0.055, 0.29], rx: 0.021, ry: 0.023, b0: idx[`f${s}Lower`] },
        { p: [fx, 0.022, 0.305], rx: 0.026, ry: 0.022, b0: idx[`f${s}Paw`] },
        { p: [fx, 0.015, 0.335], rx: 0.024, ry: 0.015, b0: idx[`f${s}Paw`] },
      ], 14),
      0.010,
      3
    );
    const bx = side * 0.076;
    addFurrySkinned(
      makeSkinnedLimb([
        { p: [bx, 0.34, -0.19], rx: 0.052, ry: 0.068, b0: idx.root, b1: idx[`b${s}Thigh`], blend: 0.65 },
        { p: [bx, 0.22, -0.21], rx: 0.04, ry: 0.048, b0: idx[`b${s}Thigh`], b1: idx[`b${s}Calf`], blend: 0.45 },
        { p: [bx, 0.11, -0.26], rx: 0.024, ry: 0.029, b0: idx[`b${s}Calf`], b1: idx[`b${s}Hock`], blend: 0.55 },
        { p: [bx, 0.038, -0.23], rx: 0.022, ry: 0.024, b0: idx[`b${s}Hock`], b1: idx[`b${s}Paw`], blend: 0.5 },
        { p: [bx, 0.015, -0.19], rx: 0.025, ry: 0.015, b0: idx[`b${s}Paw`] },
      ], 14),
      0.011,
      3
    );
  }

  // Sculpted Feline Head + 3-Layer Static Volumetric Fur Shells
  const head = b.head;
  const { headMesh, headGeo, noseMesh, applyMorphs } = createSculptedBeastHead('cat', furMat, noseMat);
  head.add(headMesh);
  const headFurShells = createStaticShellFur(headGeo, head, shellAlphaTex, 0.010, 3);
  head.add(noseMesh);

  for (const side of [-1, 1]) {
    const eye = makeEyeMesh(0.020, side > 0 ? eyeMatL : eyeMatR);
    eye.position.set(side * 0.038, 0.014, 0.077);
    eye.rotation.y = side * 0.25;
    head.add(eye);

    for (let k = -1; k <= 1; k++) {
      const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0003, 0.11, 4), whiskerMat);
      wMesh.position.set(side * 0.066, -0.02 + k * 0.009, 0.106);
      wMesh.rotation.z = Math.PI / 2 - side * (0.12 + k * 0.12);
      wMesh.rotation.y = -side * 0.25;
      head.add(wMesh);
    }
  }

  // Concave Sculpted Ears + Lynx/Caracal Ear Tufts
  const earMeshes: THREE.Mesh[] = [];
  const earTufts: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eb = side > 0 ? b.earL : b.earR;
    const ear = new THREE.Mesh(buildSculptedEar(0.095, 0.068, 0.12), furMat);
    ear.rotation.z = -side * 0.22;
    ear.rotation.y = side * 0.25;
    ear.castShadow = true;
    eb.add(ear);
    earMeshes.push(ear);

    const tuft = new THREE.Mesh(buildBladeSpine(0.048, 0.018, 0.008), furMat);
    tuft.position.set(side * 0.02, 0.09, -0.01);
    tuft.rotation.z = -side * 0.2;
    eb.add(tuft);
    earTufts.push(tuft);
  }

  // Cheek Ruffs & Neck Mane
  const cheekRuffs = buildHairStrandCluster(
    [-1, 1].flatMap((side) => [
      { pts: [[side * 0.072, -0.01, 0.04], [side * 0.115, -0.025, 0.01], [side * 0.135, -0.045, -0.02]], w: 0.015, tipW: 0.003 },
      { pts: [[side * 0.068, -0.028, 0.03], [side * 0.108, -0.05, 0.0], [side * 0.122, -0.07, -0.025]], w: 0.013, tipW: 0.003 },
    ]),
    furMat
  );
  head.add(cheekRuffs);

  const neckMane = buildHairStrandCluster(
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return {
        pts: [
          [Math.cos(a) * 0.065, Math.sin(a) * 0.068, 0.04],
          [Math.cos(a) * 0.105, Math.sin(a) * 0.102 - 0.02, -0.01],
          [Math.cos(a) * 0.095, Math.sin(a) * 0.095 - 0.04, -0.07],
        ] as [number, number, number][],
        w: 0.020,
        tipW: 0.004,
      };
    }),
    furMat
  );
  b.neck.add(neckMane);

  // Accessories
  const catAmulet = new THREE.Group();
  const cCol = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.009, 10, 24), goldMat);
  cCol.rotation.x = Math.PI / 2 - 0.35;
  catAmulet.add(cCol);
  const cGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), gemMat);
  cGem.position.set(0, -0.042, 0.072);
  catAmulet.add(cGem);
  b.neck.add(catAmulet);

  const catScarf = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.022, 10, 24), noseMat);
  catScarf.rotation.x = Math.PI / 2 - 0.35;
  b.neck.add(catScarf);

  const catArmor = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), goldMat);
  catArmor.position.set(0, 0.035, 0.04);
  b.chest.add(catArmor);

  let furTex: PBRTextureSet | null = null;
  let eyeTexL: THREE.CanvasTexture | null = null;
  let eyeTexR: THREE.CanvasTexture | null = null;

  const texKeys = { fur: '', eyeL: '', eyeR: '', morph: '' };

  const applyAppearance = (cfg: AppearanceConfig, aniso: number) => {
    // Repaint a canvas set only when its own inputs change; scale or gear toggles reuse it.
    const eyeR = cfg.heterochromia ? cfg.eyeColorR : cfg.eyeColor;
    if (changedKey(texKeys, 'fur', cfg.primaryColor, cfg.secondaryColor, cfg.pattern, aniso) || !furTex) {
      furTex?.dispose();
      furTex = createFurTextures(cfg.primaryColor, cfg.secondaryColor, cfg.pattern, aniso);
    }
    if (changedKey(texKeys, 'eyeL', cfg.eyeColor, aniso) || !eyeTexL) {
      eyeTexL?.dispose();
      eyeTexL = createEyeTexture(cfg.eyeColor, true, aniso);
    }
    if (changedKey(texKeys, 'eyeR', eyeR, aniso) || !eyeTexR) {
      eyeTexR?.dispose();
      eyeTexR = createEyeTexture(eyeR, true, aniso);
    }

    const fp = finishProps(cfg.finish);
    furMat.map = furTex.map;
    furMat.normalMap = furTex.normalMap;
    furMat.roughness = Math.max(0.68, fp.roughness);
    furMat.metalness = fp.metalness * 0.4;
    furMat.clearcoat = fp.clearcoat * 0.3;
    furMat.needsUpdate = true;

    furShellPacks.forEach((p) => p.syncFromBase(furMat));
    headFurShells.syncFromBase(furMat);

    noseMat.color.set(cfg.accentColor);
    gemMat.color.set(cfg.glowColor);
    gemMat.emissive.set(cfg.glowColor);
    eyeMatL.map = eyeTexL; eyeMatL.needsUpdate = true;
    eyeMatR.map = eyeTexR; eyeMatR.needsUpdate = true;

    const fm = cfg.faceMorphs;
    // The head morph and its fur shells are vertex loops; redo them only when the two inputs move.
    if (changedKey(texKeys, 'morph', fm.noseSize, fm.cheekbones)) {
      applyMorphs(0.5 + fm.noseSize * 0.5, fm.cheekbones);
      headFurShells.rebuildFromBase();
    }
    noseMesh.position.z = 0.134 + fm.noseSize * 0.016;

    const earSc = 1 + fm.browRidge * 0.32;
    earMeshes.forEach((em) => em.scale.set(earSc, earSc * (cfg.styleVariant === 3 ? 1.35 : 1), earSc));
    earTufts.forEach((t) => { t.visible = cfg.styleVariant === 1 || cfg.styleVariant === 3; });

    cheekRuffs.visible = cfg.secondaryVariant === 2 || cfg.secondaryVariant === 3;
    neckMane.visible = cfg.secondaryVariant === 1 || cfg.secondaryVariant === 3;

    catAmulet.visible = cfg.gearVariant === 1;
    catScarf.visible = cfg.gearVariant === 2;
    catArmor.visible = cfg.gearVariant === 3;
  };

  applyAppearance(initial, anisotropy);
  const skeletonHelper = new THREE.SkeletonHelper(root);
  skeletonHelper.visible = false;

  const update = (t: number, _dt: number, animId: string, cfg: AppearanceConfig) => {
    list.forEach((bn) => bn.rotation.set(0, 0, 0));
    b.root.position.set(0, 0.34, -0.04);
    group.scale.setScalar(cfg.scale);

    b.spine1.scale.set(cfg.build, cfg.build, 1);
    b.chest.scale.set(cfg.shoulderWidth, 1, 1);
    b.tail1.scale.set(1, 1, cfg.featureScale);

    const fold = cfg.styleVariant === 2 ? 0.92 : 0;
    const twitch = Math.sin(t * 2.9) > 0.92 ? Math.sin(t * 32) * 0.14 : 0;
    b.earL.rotation.x = fold + twitch;
    b.earR.rotation.x = fold;
    b.earL.rotation.z = fold * -0.45;
    b.earR.rotation.z = fold * 0.45;

    const tailWave = (amp: number, freq: number, lift = 0.28) => {
      b.tail1.rotation.x = lift;
      [b.tail1, b.tail2, b.tail3, b.tail4, b.tail5, b.tail6].forEach((tb, i) => {
        tb.rotation.y = Math.sin(t * freq - i * 0.55) * amp;
        tb.rotation.x += Math.cos(t * freq * 0.7 - i * 0.4) * amp * 0.35;
      });
    };

    if (animId === 'idle') {
      const br = Math.sin(t * 2.4);
      b.root.position.y = 0.34 + br * 0.006;
      b.neck.rotation.x = -0.1 + br * 0.03;
      b.head.rotation.y = Math.sin(t * 0.75) * 0.22;
      b.head.rotation.z = Math.sin(t * 0.5) * 0.06;
      tailWave(0.18, 2.2, 0.35);
    } else if (animId === 'prowl') {
      const s = t * 3.4;
      b.root.position.y = 0.26 + Math.sin(s * 2) * 0.012;
      b.spine1.rotation.x = 0.08;
      b.neck.rotation.x = 0.28;
      b.head.rotation.x = -0.26;
      b.flUpper.rotation.x = Math.sin(s) * 0.45 + 0.25;
      b.flLower.rotation.x = -Math.max(0, Math.cos(s)) * 0.65 - 0.3;
      b.frUpper.rotation.x = Math.sin(s + Math.PI) * 0.45 + 0.25;
      b.frLower.rotation.x = -Math.max(0, Math.cos(s + Math.PI)) * 0.65 - 0.3;
      b.blThigh.rotation.x = Math.sin(s + Math.PI) * 0.42 - 0.2;
      b.blCalf.rotation.x = 0.42 + Math.max(0, Math.cos(s + Math.PI)) * 0.4;
      b.brThigh.rotation.x = Math.sin(s) * 0.42 - 0.2;
      b.brCalf.rotation.x = 0.42 + Math.max(0, Math.cos(s)) * 0.4;
      tailWave(0.24, 3.0, -0.15);
    } else if (animId === 'walk') {
      const s = t * 5.2;
      b.root.position.y = 0.34 + Math.abs(Math.cos(s)) * 0.018;
      b.spine1.rotation.y = Math.sin(s) * 0.08;
      b.chest.rotation.y = -Math.sin(s) * 0.08;
      b.flUpper.rotation.x = Math.sin(s) * 0.5;
      b.flLower.rotation.x = -Math.max(0, -Math.cos(s)) * 0.6;
      b.frUpper.rotation.x = Math.sin(s + Math.PI) * 0.5;
      b.frLower.rotation.x = -Math.max(0, -Math.cos(s + Math.PI)) * 0.6;
      b.blThigh.rotation.x = Math.sin(s + Math.PI * 0.85) * 0.48;
      b.blCalf.rotation.x = Math.max(0, Math.cos(s + Math.PI * 0.85)) * 0.5;
      b.brThigh.rotation.x = Math.sin(s - Math.PI * 0.15) * 0.48;
      b.brCalf.rotation.x = Math.max(0, Math.cos(s - Math.PI * 0.15)) * 0.5;
      tailWave(0.14, 2.8, 0.55);
    } else if (animId === 'run') {
      const s = t * 9.5;
      const sp = Math.sin(s);
      b.root.position.y = 0.35 + Math.abs(sp) * 0.12;
      b.root.rotation.x = Math.cos(s) * 0.18;
      b.spine1.rotation.x = sp * 0.28;
      b.chest.rotation.x = sp * 0.22;
      b.neck.rotation.x = -sp * 0.18;
      b.flUpper.rotation.x = Math.sin(s + 0.3) * 0.92;
      b.flLower.rotation.x = -0.35 - Math.max(0, Math.cos(s)) * 0.65;
      b.frUpper.rotation.x = Math.sin(s + 0.6) * 0.92;
      b.frLower.rotation.x = -0.35 - Math.max(0, Math.cos(s + 0.3)) * 0.65;
      b.blThigh.rotation.x = -Math.sin(s) * 0.95;
      b.blCalf.rotation.x = Math.max(0, -Math.cos(s)) * 0.7;
      b.brThigh.rotation.x = -Math.sin(s + 0.3) * 0.95;
      b.brCalf.rotation.x = Math.max(0, -Math.cos(s + 0.3)) * 0.7;
      tailWave(0.12, 4.5, 0.1);
    } else if (animId === 'stretch') {
      const st = 0.5 - 0.5 * Math.cos(t * 1.4);
      b.root.position.y = 0.34 + st * 0.04;
      b.root.rotation.x = st * 0.42;
      b.spine1.rotation.x = -st * 0.32;
      b.chest.rotation.x = -st * 0.22;
      b.neck.rotation.x = -st * 0.35;
      b.flUpper.rotation.x = -st * 1.05;
      b.frUpper.rotation.x = -st * 1.05;
      b.blThigh.rotation.x = -st * 0.32;
      b.brThigh.rotation.x = -st * 0.32;
      tailWave(0.15, 2.2, 0.75 + st * 0.4);
    }
  };

  const cleanupMeshes = collectDisposables(group);
  return {
    group,
    skeleton,
    skeletonHelper,
    bones: b,
    boneCount: list.length,
    update,
    applyAppearance,
    setWireframe: (w) => {
      [furMat, noseMat, goldMat].forEach((m) => { m.wireframe = w; });
      furShellPacks.forEach((p) => p.materials.forEach((m) => { m.wireframe = w; }));
      headFurShells.materials.forEach((m) => { m.wireframe = w; });
    },
    dispose: () => {
      furTex?.dispose();
      shellAlphaTex.dispose();
      eyeTexL?.dispose();
      eyeTexR?.dispose();
      cleanupMeshes();
    },
  };
}

// ============================================================================
// 4. VOLUMETRIC SHELL-FUR DOG / WOLF (27 Bones, 4-Layer Volumetric 3D Fur!)
// ============================================================================

function buildDog(initial: AppearanceConfig, anisotropy: number): RigInstance {
  const group = new THREE.Group();
  const { root, list, map: b, idx } = createBoneTree([
    { name: 'root', pos: [0, 0.58, -0.06] },
    { name: 'spine1', parent: 'root', pos: [0, 0.02, 0.2] },
    { name: 'chest', parent: 'spine1', pos: [0, 0.01, 0.22] },
    { name: 'neck', parent: 'chest', pos: [0, 0.1, 0.14] },
    { name: 'head', parent: 'neck', pos: [0, 0.1, 0.1] },
    { name: 'jaw', parent: 'head', pos: [0, -0.042, 0.06] },
    { name: 'earL', parent: 'head', pos: [0.066, 0.082, -0.005] },
    { name: 'earR', parent: 'head', pos: [-0.066, 0.082, -0.005] },
    { name: 'tail1', parent: 'root', pos: [0, 0.03, -0.32] },
    { name: 'tail2', parent: 'tail1', pos: [0, -0.02, -0.12] },
    { name: 'tail3', parent: 'tail2', pos: [0, -0.01, -0.11] },
    { name: 'tail4', parent: 'tail3', pos: [0, 0.02, -0.1] },
    { name: 'tail5', parent: 'tail4', pos: [0, 0.04, -0.09] },
    { name: 'flUpper', parent: 'chest', pos: [0.115, -0.04, 0.04] },
    { name: 'flLower', parent: 'flUpper', pos: [0, -0.26, -0.01] },
    { name: 'flPaw', parent: 'flLower', pos: [0, -0.24, 0.02] },
    { name: 'frUpper', parent: 'chest', pos: [-0.115, -0.04, 0.04] },
    { name: 'frLower', parent: 'frUpper', pos: [0, -0.26, -0.01] },
    { name: 'frPaw', parent: 'frLower', pos: [0, -0.24, 0.02] },
    { name: 'blThigh', parent: 'root', pos: [0.118, -0.02, -0.24] },
    { name: 'blCalf', parent: 'blThigh', pos: [0, -0.22, -0.06] },
    { name: 'blHock', parent: 'blCalf', pos: [0, -0.18, -0.03] },
    { name: 'blPaw', parent: 'blHock', pos: [0, -0.11, 0.05] },
    { name: 'brThigh', parent: 'root', pos: [-0.118, -0.02, -0.24] },
    { name: 'brCalf', parent: 'brThigh', pos: [0, -0.22, -0.06] },
    { name: 'brHock', parent: 'brCalf', pos: [0, -0.18, -0.03] },
    { name: 'brPaw', parent: 'brHock', pos: [0, -0.11, 0.05] },
  ]);

  group.add(root);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);

  const furMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.86,
    metalness: 0.01,
    sheen: 0.55,
    sheenColor: new THREE.Color('#fff2e6'),
    normalScale: new THREE.Vector2(1.15, 1.15),
    side: THREE.DoubleSide,
  });
  const shellAlphaTex = createFurShellAlphaTexture(1.0, anisotropy);
  const furShellPacks: FurShellPack[] = [];

  const noseMat = new THREE.MeshPhysicalMaterial({ color: '#171618', roughness: 0.22, clearcoat: 0.85 });
  const tongueMat = new THREE.MeshPhysicalMaterial({ color: '#d46a72', roughness: 0.3, clearcoat: 0.55 });
  const gearMat = new THREE.MeshPhysicalMaterial({ color: initial.accentColor, roughness: 0.45, metalness: 0.14 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#b4bcc8', roughness: 0.22, metalness: 0.92 });
  const eyeMatL = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
  const eyeMatR = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });

  const addFurrySkinned = (geom: THREE.BufferGeometry, furLen: number, layers = 4) => {
    const m = new THREE.SkinnedMesh(geom, furMat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.bind(skeleton);
    group.add(m);
    furShellPacks.push(createShellFurForSkinned(geom, skeleton, group, shellAlphaTex, furLen, layers));
    return m;
  };

  // Sculpted Canine Body + 4-Shell Volumetric Fur
  addFurrySkinned(
    buildSculptedLoft(
      [
        { p: [0, 0.58, -0.40], rx: 0.098, ry: 0.112, w: [[idx.root, 1]], profile: 'quadTorso' },
        { p: [0, 0.60, -0.26], rx: 0.14, ry: 0.155, w: [[idx.root, 0.85], [idx.spine1, 0.15]], profile: 'quadTorso' },
        { p: [0, 0.59, -0.06], rx: 0.118, ry: 0.132, w: [[idx.root, 0.45], [idx.spine1, 0.55]], profile: 'quadTorso' },
        { p: [0, 0.60, 0.16], rx: 0.145, ry: 0.188, w: [[idx.spine1, 0.4], [idx.chest, 0.6]], profile: 'quadTorso' },
        { p: [0, 0.61, 0.36], rx: 0.152, ry: 0.198, w: [[idx.chest, 0.9], [idx.neck, 0.1]], profile: 'quadTorso' },
        { p: [0, 0.66, 0.48], rx: 0.114, ry: 0.132, w: [[idx.chest, 0.45], [idx.neck, 0.55]], profile: 'quadTorso' },
        { p: [0, 0.74, 0.56], rx: 0.092, ry: 0.098, w: [[idx.neck, 0.75], [idx.head, 0.25]], profile: 'limbMuscle' },
        { p: [0, 0.80, 0.62], rx: 0.09, ry: 0.092, w: [[idx.neck, 0.2], [idx.head, 0.8]], profile: 'limbMuscle' },
      ],
      26,
      [1, 0, 0]
    ),
    0.022,
    4
  );

  // Bushy Wolf Tail + Volumetric Fur Shells
  addFurrySkinned(
    buildSculptedLoft(
      [
        { p: [0, 0.61, -0.37], rx: 0.044, ry: 0.048, w: [[idx.root, 0.35], [idx.tail1, 0.65]] },
        { p: [0, 0.59, -0.50], rx: 0.048, ry: 0.056, w: [[idx.tail1, 0.5], [idx.tail2, 0.5]] },
        { p: [0, 0.58, -0.61], rx: 0.046, ry: 0.054, w: [[idx.tail2, 0.45], [idx.tail3, 0.55]] },
        { p: [0, 0.60, -0.71], rx: 0.036, ry: 0.042, w: [[idx.tail3, 0.4], [idx.tail4, 0.6]] },
        { p: [0, 0.64, -0.80], rx: 0.022, ry: 0.025, w: [[idx.tail4, 0.3], [idx.tail5, 0.7]] },
        { p: [0, 0.66, -0.86], rx: 0.012, ry: 0.012, w: [[idx.tail5, 1]] },
      ],
      14,
      [1, 0, 0]
    ),
    0.024,
    4
  );

  for (const side of [-1, 1]) {
    const s = side > 0 ? 'l' : 'r';
    const fx = side * 0.115;
    addFurrySkinned(
      makeSkinnedLimb([
        { p: [fx, 0.59, 0.40], rx: 0.068, ry: 0.082, b0: idx.chest, b1: idx[`f${s}Upper`], blend: 0.65 },
        { p: [fx, 0.36, 0.39], rx: 0.046, ry: 0.052, b0: idx[`f${s}Upper`] },
        { p: [fx, 0.28, 0.39], rx: 0.038, ry: 0.042, b0: idx[`f${s}Upper`], b1: idx[`f${s}Lower`], blend: 0.5 },
        { p: [fx, 0.09, 0.40], rx: 0.031, ry: 0.034, b0: idx[`f${s}Lower`] },
        { p: [fx, 0.034, 0.42], rx: 0.04, ry: 0.03, b0: idx[`f${s}Paw`] },
        { p: [fx, 0.022, 0.47], rx: 0.036, ry: 0.022, b0: idx[`f${s}Paw`] },
      ], 14),
      0.014,
      3
    );
    const bx = side * 0.118;
    addFurrySkinned(
      makeSkinnedLimb([
        { p: [bx, 0.58, -0.29], rx: 0.078, ry: 0.105, b0: idx.root, b1: idx[`b${s}Thigh`], blend: 0.65 },
        { p: [bx, 0.37, -0.32], rx: 0.06, ry: 0.074, b0: idx[`b${s}Thigh`], b1: idx[`b${s}Calf`], blend: 0.45 },
        { p: [bx, 0.18, -0.40], rx: 0.036, ry: 0.042, b0: idx[`b${s}Calf`], b1: idx[`b${s}Hock`], blend: 0.55 },
        { p: [bx, 0.055, -0.35], rx: 0.034, ry: 0.036, b0: idx[`b${s}Hock`], b1: idx[`b${s}Paw`], blend: 0.5 },
        { p: [bx, 0.022, -0.29], rx: 0.038, ry: 0.022, b0: idx[`b${s}Paw`] },
      ], 14),
      0.016,
      3
    );
  }

  // Sculpted Canine Head + 3-Layer Static Volumetric Fur Shells
  const head = b.head;
  const { headMesh, headGeo, noseMesh, applyMorphs } = createSculptedBeastHead('dog', furMat, noseMat);
  head.add(headMesh);
  const headFurShells = createStaticShellFur(headGeo, head, shellAlphaTex, 0.013, 3);
  head.add(noseMesh);

  const jawMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.046, 0.155, 14), furMat);
  jawMesh.rotation.x = Math.PI / 2;
  jawMesh.scale.set(1, 1, 0.5);
  jawMesh.position.set(0, -0.008, 0.105);
  b.jaw.add(jawMesh);

  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.055, 6, 10), tongueMat);
  tongue.rotation.x = Math.PI / 2 + 0.25;
  tongue.scale.set(1.1, 1, 0.4);
  tongue.position.set(0, 0.006, 0.13);
  b.jaw.add(tongue);

  for (const side of [-1, 1]) {
    const eye = makeEyeMesh(0.021, side > 0 ? eyeMatL : eyeMatR);
    eye.position.set(side * 0.052, 0.032, 0.097);
    eye.rotation.y = side * 0.28;
    head.add(eye);
  }

  const earSets: { erect: THREE.Mesh; floppy: THREE.Mesh }[] = [];
  for (const side of [-1, 1]) {
    const eb = side > 0 ? b.earL : b.earR;
    const erect = new THREE.Mesh(buildSculptedEar(0.14, 0.088, 0.1), furMat);
    erect.rotation.z = -side * 0.16;
    erect.rotation.y = side * 0.22;
    erect.castShadow = true;
    eb.add(erect);

    const floppy = new THREE.Mesh(buildSculptedEar(0.16, 0.092, -0.18), furMat);
    floppy.rotation.x = Math.PI - 0.32;
    floppy.rotation.z = side * 0.24;
    floppy.position.set(side * 0.025, 0.01, 0.02);
    floppy.castShadow = true;
    eb.add(floppy);
    earSets.push({ erect, floppy });
  }

  const wolfMane = buildHairStrandCluster(
    Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      return {
        pts: [
          [Math.cos(a) * 0.095, Math.sin(a) * 0.105, 0.06],
          [Math.cos(a) * 0.155, Math.sin(a) * 0.165 - 0.03, -0.02],
          [Math.cos(a) * 0.135, Math.sin(a) * 0.145 - 0.06, -0.12],
        ] as [number, number, number][],
        w: 0.032,
        tipW: 0.006,
      };
    }),
    furMat
  );
  b.neck.add(wolfMane);

  // Sleek Contoured Dog Gear (ZERO floating boxes!)
  const collarGroup = new THREE.Group();
  const colRing = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.017, 12, 28), gearMat);
  colRing.rotation.x = Math.PI / 2 - 0.35;
  collarGroup.add(colRing);
  const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 18), steelMat);
  tag.rotation.x = Math.PI / 2;
  tag.position.set(0, -0.07, 0.115);
  collarGroup.add(tag);
  b.neck.add(collarGroup);

  const spikeRing = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.04, 8), steelMat);
    sp.position.set(Math.cos(a) * 0.132, Math.sin(a) * 0.045, Math.sin(a) * 0.125);
    sp.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.4);
    spikeRing.add(sp);
  }
  collarGroup.add(spikeRing);

  const battleHarness = new THREE.Group();
  const hArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.155, 0.16, 18, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
    steelMat
  );
  hArc.position.set(0, -0.03, 0.03);
  hArc.rotation.x = -0.35;
  battleHarness.add(hArc);
  const hStrap = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.017, 8, 28), gearMat);
  hStrap.scale.set(0.92, 1.15, 1);
  hStrap.position.set(0, 0, -0.04);
  battleHarness.add(hStrap);
  b.chest.add(battleHarness);

  let furTex: PBRTextureSet | null = null;
  let eyeTexL: THREE.CanvasTexture | null = null;
  let eyeTexR: THREE.CanvasTexture | null = null;

  const texKeys = { fur: '', eyeL: '', eyeR: '', morph: '' };

  const applyAppearance = (cfg: AppearanceConfig, aniso: number) => {
    // Repaint a canvas set only when its own inputs change; scale or gear toggles reuse it.
    const eyeR = cfg.heterochromia ? cfg.eyeColorR : cfg.eyeColor;
    if (changedKey(texKeys, 'fur', cfg.primaryColor, cfg.secondaryColor, cfg.pattern, aniso) || !furTex) {
      furTex?.dispose();
      furTex = createFurTextures(cfg.primaryColor, cfg.secondaryColor, cfg.pattern, aniso);
    }
    if (changedKey(texKeys, 'eyeL', cfg.eyeColor, aniso) || !eyeTexL) {
      eyeTexL?.dispose();
      eyeTexL = createEyeTexture(cfg.eyeColor, false, aniso);
    }
    if (changedKey(texKeys, 'eyeR', eyeR, aniso) || !eyeTexR) {
      eyeTexR?.dispose();
      eyeTexR = createEyeTexture(eyeR, false, aniso);
    }

    const fp = finishProps(cfg.finish);
    furMat.map = furTex.map;
    furMat.normalMap = furTex.normalMap;
    furMat.roughness = Math.max(0.70, fp.roughness);
    furMat.metalness = fp.metalness * 0.35;
    furMat.clearcoat = fp.clearcoat * 0.25;
    furMat.needsUpdate = true;

    furShellPacks.forEach((p) => p.syncFromBase(furMat));
    headFurShells.syncFromBase(furMat);

    gearMat.color.set(cfg.accentColor);
    eyeMatL.map = eyeTexL; eyeMatL.needsUpdate = true;
    eyeMatR.map = eyeTexR; eyeMatR.needsUpdate = true;

    const fm = cfg.faceMorphs;
    // The head morph and its fur shells are vertex loops; redo them only when the two inputs move.
    if (changedKey(texKeys, 'morph', fm.noseSize, fm.cheekbones)) {
      applyMorphs(0.5 + fm.noseSize * 0.5, fm.cheekbones);
      headFurShells.rebuildFromBase();
    }
    noseMesh.position.z = 0.252 + fm.noseSize * 0.028;
    b.jaw.scale.set(1, 1, 1 + fm.noseSize * 0.18);

    const earSc = 1 + fm.browRidge * 0.3;
    earSets.forEach(({ erect, floppy }) => {
      erect.visible = cfg.styleVariant !== 1;
      floppy.visible = cfg.styleVariant === 1;
      erect.scale.set(earSc, earSc * (cfg.styleVariant === 3 ? 1.25 : 1), earSc);
      floppy.scale.setScalar(earSc);
    });

    wolfMane.visible = cfg.secondaryVariant === 1 || cfg.secondaryVariant === 2;
    wolfMane.scale.setScalar(cfg.secondaryVariant === 2 ? 1.2 : 0.92);

    // Gear: 0 = None, 1 = Leather Collar, 2 = Spiked Collar, 3 = Battle Harness
    collarGroup.visible = cfg.gearVariant === 1 || cfg.gearVariant === 2;
    spikeRing.visible = cfg.gearVariant === 2;
    battleHarness.visible = cfg.gearVariant === 3;
  };

  applyAppearance(initial, anisotropy);
  const skeletonHelper = new THREE.SkeletonHelper(root);
  skeletonHelper.visible = false;

  const update = (t: number, _dt: number, animId: string, cfg: AppearanceConfig) => {
    list.forEach((bn) => bn.rotation.set(0, 0, 0));
    b.root.position.set(0, 0.58, -0.06);
    group.scale.setScalar(cfg.scale);

    b.spine1.scale.set(cfg.build, cfg.build, 1);
    b.chest.scale.set(cfg.shoulderWidth, 1, 1);
    b.tail1.scale.set(1, 1, cfg.featureScale);

    if (cfg.styleVariant === 2) {
      b.earL.rotation.x = 0.48;
      b.earR.rotation.x = 0.48;
    }

    const wag = (amp: number, freq: number, lift = 0.35) => {
      b.tail1.rotation.x = lift;
      [b.tail1, b.tail2, b.tail3, b.tail4, b.tail5].forEach((tb, i) => {
        tb.rotation.y = Math.sin(t * freq - i * 0.42) * amp;
      });
    };

    if (animId === 'idle') {
      const br = Math.sin(t * 2.5);
      b.root.position.y = 0.58 + br * 0.008;
      b.head.rotation.y = Math.sin(t * 0.85) * 0.18;
      b.head.rotation.z = Math.sin(t * 0.65) * 0.07;
      b.jaw.rotation.x = 0.14 + Math.sin(t * 6.5) * 0.06;
      wag(0.28, 6.2, 0.35);
    } else if (animId === 'trot') {
      const s = t * 6.4;
      b.root.position.y = 0.58 + Math.abs(Math.sin(s)) * 0.032;
      b.flUpper.rotation.x = Math.sin(s) * 0.56;
      b.flLower.rotation.x = -Math.max(0, -Math.cos(s)) * 0.62;
      b.frUpper.rotation.x = Math.sin(s + Math.PI) * 0.56;
      b.frLower.rotation.x = -Math.max(0, -Math.cos(s + Math.PI)) * 0.62;
      b.blThigh.rotation.x = Math.sin(s + Math.PI) * 0.52;
      b.blCalf.rotation.x = Math.max(0, Math.cos(s + Math.PI)) * 0.55;
      b.brThigh.rotation.x = Math.sin(s) * 0.52;
      b.brCalf.rotation.x = Math.max(0, Math.cos(s)) * 0.55;
      b.neck.rotation.x = 0.08 + Math.sin(s * 2) * 0.04;
      b.jaw.rotation.x = 0.18 + Math.sin(t * 7.5) * 0.05;
      wag(0.2, 5.5, 0.45);
    } else if (animId === 'gallop') {
      const s = t * 9.8;
      const sp = Math.sin(s);
      b.root.position.y = 0.60 + Math.abs(sp) * 0.15;
      b.root.rotation.x = Math.cos(s) * 0.16;
      b.spine1.rotation.x = sp * 0.24;
      b.flUpper.rotation.x = Math.sin(s + 0.3) * 0.92;
      b.flLower.rotation.x = -0.3 - Math.max(0, Math.cos(s)) * 0.65;
      b.frUpper.rotation.x = Math.sin(s + 0.6) * 0.92;
      b.frLower.rotation.x = -0.3 - Math.max(0, Math.cos(s + 0.3)) * 0.65;
      b.blThigh.rotation.x = -Math.sin(s) * 0.95;
      b.blCalf.rotation.x = Math.max(0, -Math.cos(s)) * 0.7;
      b.brThigh.rotation.x = -Math.sin(s + 0.3) * 0.95;
      b.brCalf.rotation.x = Math.max(0, -Math.cos(s + 0.3)) * 0.7;
      b.jaw.rotation.x = 0.24;
      wag(0.14, 6.0, 0.1);
    } else if (animId === 'sit') {
      b.root.position.set(0, 0.32, -0.14);
      b.root.rotation.x = -0.62;
      b.spine1.rotation.x = 0.18;
      b.neck.rotation.x = 0.32;
      b.head.rotation.x = 0.12;
      b.head.rotation.z = Math.sin(t * 1.1) * 0.14;
      b.flUpper.rotation.x = 0.46;
      b.frUpper.rotation.x = 0.46;
      b.blThigh.rotation.x = -0.65;
      b.blCalf.rotation.x = 1.45;
      b.blHock.rotation.x = -0.25;
      b.brThigh.rotation.x = -0.65;
      b.brCalf.rotation.x = 1.45;
      b.brHock.rotation.x = -0.25;
      b.jaw.rotation.x = 0.18 + Math.sin(t * 6.5) * 0.05;
      wag(0.32, 7.2, -0.35);
    } else if (animId === 'bark') {
      const p = (t * 2.2) % 1;
      const bark = p < 0.35 ? Math.sin((p / 0.35) * Math.PI) : 0;
      b.root.position.y = 0.58 + bark * 0.04;
      b.chest.rotation.x = -bark * 0.14;
      b.neck.rotation.x = -0.18 - bark * 0.28;
      b.head.rotation.x = -bark * 0.24;
      b.jaw.rotation.x = 0.06 + bark * 0.56;
      b.earL.rotation.x = -bark * 0.18;
      b.earR.rotation.x = -bark * 0.18;
      wag(0.24, 8.5, 0.55);
    }
  };

  const cleanupMeshes = collectDisposables(group);
  return {
    group,
    skeleton,
    skeletonHelper,
    bones: b,
    boneCount: list.length,
    update,
    applyAppearance,
    setWireframe: (w) => {
      [furMat, noseMat, gearMat, steelMat].forEach((m) => { m.wireframe = w; });
      furShellPacks.forEach((p) => p.materials.forEach((m) => { m.wireframe = w; }));
      headFurShells.materials.forEach((m) => { m.wireframe = w; });
    },
    dispose: () => {
      furTex?.dispose();
      shellAlphaTex.dispose();
      eyeTexL?.dispose();
      eyeTexR?.dispose();
      cleanupMeshes();
    },
  };
}

export function createSpeciesRig(
  species: SpeciesId,
  config: AppearanceConfig,
  anisotropy: number
): RigInstance {
  const rig = species === 'human' ? buildHuman(config, anisotropy)
    : species === 'cat' ? buildCat(config, anisotropy)
    : species === 'dog' ? buildDog(config, anisotropy)
    : buildDragon(config, anisotropy);
  const disposeRig = rig.dispose;
  // The helper owns its own line geometry and material outside the rig group.
  rig.dispose = () => { disposeRig(); rig.skeletonHelper.dispose(); };
  return rig;
}
