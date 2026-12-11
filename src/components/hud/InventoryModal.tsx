import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Eye,
  Heart,
  Info,
  Lock,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import {
  BAG_ITEM_DEFS,
  type BagGridEntry,
  type BagItemCategory,
  type BagItemId,
  buildBagGridEntries,
  type InventoryState,
  makeGearPieceItemId,
  MAX_BAG_SLOTS,
  parseGearPieceItemId,
  PIECE_SLOT_LABEL_TH,
  SET_PIECE_NAMES_TH,
} from '../../game/inventory';
import {
  ARMOR_SET_DEFS,
  ARMOR_SET_ORDER,
  type ArmorSetTier,
  type EquippedGearMap,
  type GearPieceSlot,
  type GearSlotTier,
  getGearPieceStatContribution,
} from '../../game/progression';
import type { WeaponMode } from '../../game/character';
import { resolveAssetUrl } from '../../config/assetManifest';
import { BagItemIcon } from './BagItemIcon';

interface EquipSlotLayout {
  slotId: GearPieceSlot;
  leftPct: string;
  topPct: string;
  widthPct: string;
  heightPct: string;
  shortTag: string;
}

// 8 Independent Equipment Slots aligned inside the artwork's inner frames
const EQUIP_SLOTS: readonly EquipSlotLayout[] = [
  { slotId: 'helm', leftPct: '25.99%', topPct: '26.30%', widthPct: '5.47%', heightPct: '9.44%', shortTag: 'หัว' },
  { slotId: 'arms', leftPct: '14.95%', topPct: '31.30%', widthPct: '4.95%', heightPct: '8.70%', shortTag: 'แขน' },
  { slotId: 'neck', leftPct: '37.40%', topPct: '31.30%', widthPct: '4.90%', heightPct: '8.70%', shortTag: 'สร้อย' },
  { slotId: 'sword', leftPct: '11.15%', topPct: '47.69%', widthPct: '5.00%', heightPct: '8.80%', shortTag: 'ดาบ' },
  { slotId: 'bow', leftPct: '17.76%', topPct: '47.69%', widthPct: '5.05%', heightPct: '8.80%', shortTag: 'ธนู' },
  { slotId: 'armor', leftPct: '26.04%', topPct: '46.67%', widthPct: '5.36%', heightPct: '9.54%', shortTag: 'เกราะ' },
  { slotId: 'boots', leftPct: '26.04%', topPct: '67.87%', widthPct: '5.42%', heightPct: '9.72%', shortTag: 'ขา' },
  { slotId: 'ring', leftPct: '37.34%', topPct: '64.17%', widthPct: '4.95%', heightPct: '8.80%', shortTag: 'แหวน' },
];

const TIER_PILL_LABEL: Record<GearSlotTier, string> = {
  none: 'ปกติ',
  lv1: 'Lv.1',
  lv10: 'Lv.10',
  lv20: 'Lv.20',
  lv30: 'Lv.30',
  lv40: 'Lv.40',
  lv50: 'Lv.50',
};

const RARITY_LABEL_TH: Record<'common' | 'rare' | 'epic' | 'legendary', string> = {
  common: 'ทั่วไป',
  rare: 'หายาก',
  epic: 'มหากาพย์',
  legendary: 'ตำนาน',
};

const CATEGORY_LABEL_TH: Record<BagItemCategory, string> = {
  equipment: 'อุปกรณ์สวมใส่',
  consumable: 'ยา / คัมภีร์ใช้งาน',
  material: 'แร่ / วัตถุดิบตีบวก',
  quest: 'ไอเทมภารกิจ / ขุมทรัพย์',
};

function formatStatNum(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
}

function getDetailedItemLore(
  itemId: BagItemId,
  inventory: InventoryState,
  playerMaxHp: number,
): string[] {
  const parsed = parseGearPieceItemId(itemId);
  if (parsed) {
    const setDef = ARMOR_SET_DEFS[parsed.tier];
    const isWeapon = parsed.piece === 'sword' || parsed.piece === 'bow';
    const isArmorBody =
      parsed.piece === 'helm' ||
      parsed.piece === 'armor' ||
      parsed.piece === 'arms' ||
      parsed.piece === 'boots';
    const lines = [
      `ตำแหน่งสวมใส่: ${PIECE_SLOT_LABEL_TH[parsed.piece]} · ระดับ ${setDef.nameTh}`,
      setDef.description,
    ];
    if (isWeapon) {
      lines.push(
        parsed.piece === 'sword'
          ? 'สายอาวุธดาบและโล่: โจมตีประชิดแรง +9% ATK และปลดล็อกสกิลสายดาบ'
          : 'สายอาวุธธนู: ยิงระยะไกลแม่นยำ +5% ATK และปลดล็อกสกิลสายธนู',
      );
    } else if (isArmorBody) {
      lines.push('สามารถนำไปตีบวกเพิ่มพลัง +1 ถึง +15 ได้ที่ NPC ช่างตีเหล็กหน้าหมู่บ้าน');
    } else {
      lines.push('เครื่องประดับช่วยเสริมอัตราคริติคอลและพลังรบโดยรวม และตีบวกเพิ่มได้ถึง +15');
    }
    return lines;
  }

  if (itemId.startsWith('set_')) {
    const tier = BAG_ITEM_DEFS[itemId]?.setTier;
    if (tier) {
      const def = ARMOR_SET_DEFS[tier];
      return [
        `กดสวมใส่เพื่อสวมอุปกรณ์ครบชุด ${def.shortName} (หมวก, เสื้อเกราะ, แขน, รองเท้า, แหวน, สร้อย, ดาบ, ธนู) ทุกชิ้นที่มีในกระเป๋าทันที`,
        def.description,
        'ค่าสถานะทั้งชุดคำนวณจากชิ้นส่วนทั้ง 6 ส่วน + อาวุธที่ถือใช้งานอยู่ ณ ขณะนั้น',
      ];
    }
  }

  switch (itemId) {
    case 'hp_potion': {
      const healEst = Math.max(25, Math.round(playerMaxHp * 0.45));
      return [
        `ฟื้นฟูพลังชีวิต 45% ของ Max HP ทันที (ประมาณ +${healEst.toLocaleString()} HP จาก Max HP ปัจจุบัน ${playerMaxHp.toLocaleString()})`,
        'สามารถกดปุ่ม [H] บนคีย์บอร์ด หรือปุ่มยาด่วนบนหน้าจอระหว่างต่อสู้ได้ทันที',
      ];
    }
    case 'divine_elixir':
      return [
        `ฟื้นฟูพลังชีวิตกลับเต็ม 100% ทันที (สูงสุด ${playerMaxHp.toLocaleString()} HP)`,
        'เหมาะสำหรับใช้ในจังหวะสู้บอสหรือสถานการณ์ฉุกเฉิน',
      ];
    case 'exp_potion':
      return [
        'มอบค่าประสบการณ์ +180 EXP ทันทีเมื่อกดใช้งาน',
        'ใช้ได้เมื่อระดับตัวละครยังไม่ถึง Lv.50',
      ];
    case 'warp_scroll':
      return [
        'เปิดประตูมิตินำตัวละครวาร์ปกลับสู่หมู่บ้านสเตมิน่าทันทีจากทุกแผนที่',
        'ใช้ 1 ใบต่อการวาร์ป 1 ครั้ง (ซื้อเพิ่มได้ที่ร้านค้า NPC)',
      ];
    case 'transform_scroll':
      return [
        'คัมภีร์ต้องห้ามสำหรับปลดปล่อยร่างเทพเซราฟิม นาน 10 นาที (600 วินาที)',
        'ระหว่างแปลงร่าง: เพิ่มพลังชีวิต, ATK x1.55, DEF และอัตราคริติคอล +14%',
        'ใช้ 1 ใบต่อการแปลงร่าง 1 ครั้ง · หากหมดแล้วจะไม่สามารถแปลงร่างได้จนกว่าจะซื้อเพิ่มจากร้าน NPC (3,000 G)',
      ];
    case 'ancient_key':
      return [
        'กุญแจเปิดหีบสมบัติโบราณ กดใช้รับทันที +120 ทอง และ +80 EXP',
      ];
    case 'mana_shard':
      return [
        'ผลึกพลังเวทมนตร์จากมอนสเตอร์ กดใช้เพื่อดูดซับ +60 EXP ทันที หรือนำไปขายที่ร้านค้าได้ 25 G',
      ];
    case 'magic_scroll':
      return [
        'คัมภีร์อักขระโบราณ กดใช้เพื่อรับ +120 EXP ทันที หรือขายแลก 50 G ที่ร้านค้า NPC',
      ];
    case 'boss_core':
      return [
        'แก่นวิญญาณอันทรงพลังที่ดรอปจากบอส กดใช้เพื่อรับ +240 EXP ทันที หรือขายแลก 150 G',
      ];
    case 'beast_trophy':
      return [
        'เขี้ยวอสูรที่เก็บได้จากการล่ามอนสเตอร์',
        'นำไปขายที่ร้านค้า NPC เพื่อแลกเหรียญทอง (18 G ต่อชิ้น)',
      ];
    case 'crystal_seal':
      return [
        'แร่ผนึกคริสตั้นที่ขุดได้จากสายแร่ในแผนที่ต่างๆ',
        'นำไปคุยกับ NPC ช่างตีเหล็กหน้าบ้านเพื่อหลอมสกัดเป็นหินตีบวกธรรมดา/ระดับสูง/ซุปเปอร์',
      ];
    case 'upgrade_stone_normal':
      return [
        'หินตีบวกมาตรฐานสำหรับอัพเกรดอุปกรณ์ +1 ถึง +15 ที่ NPC ช่างตีเหล็ก',
        'ช่วง +1 ถึง +5 โอกาสสำเร็จ 100% · หลัง +5 หากล้มเหลวมีโอกาสระดับลดหรือเสียหายเล็กน้อย',
      ];
    case 'upgrade_stone_high':
      return [
        'หินสกัดระดับสูงสำหรับการตีบวกที่ NPC ช่างตีเหล็ก',
        'คุณสมบัติพิเศษ: ป้องกันอุปกรณ์ลดระดับและป้องกันอุปกรณ์เสียหาย 100% หากตีบวกไม่ติด',
      ];
    case 'upgrade_stone_super':
      return [
        'หินซุปเปอร์ระดับตำนานสำหรับตีบวกอุปกรณ์ที่ NPC ช่างตีเหล็ก',
        'คุณสมบัติพิเศษ: ตีบวกติดสำเร็จ 100% แน่นอนทุกระดับจนถึง +15',
      ];
    case 'mining_gloves':
      return [
        'ถุงมือขุดแร่พิเศษที่ช่วยลดระยะเวลาขุดผนึกคริสตั้นจาก 5 วินาที เหลือเพียง 3 วินาที',
        inventory.miningGloveDurability > 0
          ? `ความทนทานคู่ที่กำลังใช้งาน: ${inventory.miningGloveDurability}/100 ครั้ง (สำรองในกระเป๋า ${inventory.miningGloves} คู่)`
          : `ยังไม่ได้เริ่มใช้ความทนทาน (มีในกระเป๋า ${inventory.miningGloves} คู่ · 100 ครั้งต่อคู่)`,
      ];
    default:
      return [BAG_ITEM_DEFS[itemId]?.shortEffect ?? 'ไอเทมในกระเป๋าผจญภัย'];
  }
}

export interface InventoryModalProps {
  inventory: InventoryState;
  weaponMode: WeaponMode;
  armorEquipped: boolean;
  equippedSet: ArmorSetTier;
  equippedGear: EquippedGearMap;
  isDivine: boolean;
  playerLevel: number;
  playerHp: number;
  playerMaxHp: number;
  playerAtk: number;
  playerDef: number;
  onClose: () => void;
  onUseItem: (itemId: BagItemId) => boolean;
  onEquipArmorSet: (tier: ArmorSetTier) => { ok: boolean; message: string };
  onEquipGearPiece: (piece: GearPieceSlot, tier: GearSlotTier) => { ok: boolean; message: string };
  onToggleArmor: () => void;
  onWeaponModeChange: (mode: WeaponMode) => void;
  onOpenShop: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = React.memo(
  ({
    inventory,
    weaponMode,
    armorEquipped,
    equippedSet,
    equippedGear,
    isDivine,
    playerLevel,
    playerHp,
    playerMaxHp,
    playerAtk,
    playerDef,
    onClose,
    onUseItem,
    onEquipArmorSet,
    onEquipGearPiece,
    onToggleArmor,
    onWeaponModeChange,
    onOpenShop,
  }) => {
    const [selectedItemId, setSelectedItemId] = useState<BagItemId>(
      makeGearPieceItemId(
        equippedGear.armor === 'none' ? 'lv1' : equippedGear.armor,
        'armor',
      ),
    );
    const [focusedSlot, setFocusedSlot] = useState<GearPieceSlot | null>('armor');
    const [detailOpen, setDetailOpen] = useState(false);
    const [actionHint, setActionHint] = useState<string | null>(null);

    useEffect(() => {
      const handleKey = (e: KeyboardEvent) => {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (detailOpen) {
            setDetailOpen(false);
          } else {
            onClose();
          }
          return;
        }
        if (e.code === 'KeyB' || e.code === 'KeyI') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      };
      window.addEventListener('keydown', handleKey, true);
      return () => window.removeEventListener('keydown', handleKey, true);
    }, [detailOpen, onClose]);

    const bagEntries = useMemo(
      () => buildBagGridEntries(inventory, weaponMode, armorEquipped, equippedSet, equippedGear),
      [inventory, weaponMode, armorEquipped, equippedSet, equippedGear],
    );

    const entryBySlot = useMemo(() => {
      const map = new Map<number, BagGridEntry>();
      for (const entry of bagEntries) {
        map.set(entry.slotIndex, entry);
      }
      return map;
    }, [bagEntries]);

    const selectedDef = BAG_ITEM_DEFS[selectedItemId] ?? BAG_ITEM_DEFS.hp_potion;
    const activeSetDef = ARMOR_SET_DEFS[equippedSet];

    const triggerActionFeedback = (msg: string) => {
      setActionHint(msg);
      window.setTimeout(() => {
        setActionHint((curr) => (curr === msg ? null : curr));
      }, 2800);
    };

    const getOwnedCount = (id: BagItemId): number => {
      const parsed = parseGearPieceItemId(id);
      if (parsed) {
        return inventory.pieceCounts?.[parsed.tier]?.[parsed.piece] ?? 0;
      }
      const setTier = id.startsWith('set_') ? BAG_ITEM_DEFS[id]?.setTier : undefined;
      if (setTier) {
        return inventory.setCounts?.[setTier] ?? 0;
      }
      switch (id) {
        case 'hp_potion':
          return inventory.hpPotions;
        case 'exp_potion':
          return inventory.expPotions;
        case 'divine_elixir':
          return inventory.divineElixirs;
        case 'warp_scroll':
          return inventory.warpScrolls;
        case 'transform_scroll':
          return inventory.transformScrolls;
        case 'ancient_key':
          return inventory.ancientKeys;
        case 'mana_shard':
          return inventory.manaShards;
        case 'magic_scroll':
          return inventory.magicScrolls;
        case 'beast_trophy':
          return inventory.beastTrophies;
        case 'boss_core':
          return inventory.bossCores;
        case 'crystal_seal':
          return inventory.crystalSeals;
        case 'upgrade_stone_normal':
          return inventory.upgradeStonesNormal;
        case 'upgrade_stone_high':
          return inventory.upgradeStonesHigh;
        case 'upgrade_stone_super':
          return inventory.upgradeStonesSuper;
        case 'mining_gloves':
          return inventory.miningGloves + (inventory.miningGloveDurability > 0 ? 1 : 0);
        default:
          return 1;
      }
    };

    const ownsPieceTier = (piece: GearPieceSlot, tier: ArmorSetTier): boolean => {
      const pieceCnt = inventory.pieceCounts?.[tier]?.[piece] ?? 0;
      const fullSetCnt = inventory.setCounts?.[tier] ?? 0;
      return pieceCnt > 0 || fullSetCnt > 0;
    };

    const handleEquipPieceTier = (piece: GearPieceSlot, tier: GearSlotTier) => {
      const res = onEquipGearPiece(piece, tier);
      if (res.ok && tier !== 'none') {
        setSelectedItemId(makeGearPieceItemId(tier, piece));
        if (piece === 'sword') onWeaponModeChange('sword');
        if (piece === 'bow') onWeaponModeChange('bow');
      }
      triggerActionFeedback(res.message);
    };

    const handlePrimaryAction = (itemId: BagItemId) => {
      const def = BAG_ITEM_DEFS[itemId];
      const parsedPiece = parseGearPieceItemId(itemId);
      if (parsedPiece) {
        const isWeaponSlot = parsedPiece.piece === 'sword' || parsedPiece.piece === 'bow';
        const isSameTier = equippedGear[parsedPiece.piece] === parsedPiece.tier;
        const isWieldingThisWeapon =
          (parsedPiece.piece === 'sword' && weaponMode === 'sword') ||
          (parsedPiece.piece === 'bow' && weaponMode === 'bow');

        if (isWeaponSlot) {
          if (!isSameTier) {
            handleEquipPieceTier(parsedPiece.piece, parsedPiece.tier);
          } else if (!isWieldingThisWeapon) {
            onWeaponModeChange(parsedPiece.piece as WeaponMode);
            triggerActionFeedback(
              `ถือใช้งาน ${SET_PIECE_NAMES_TH[parsedPiece.tier][parsedPiece.piece]} แล้ว`,
            );
          }
          return;
        }

        if (isSameTier) {
          handleEquipPieceTier(parsedPiece.piece, 'none');
        } else {
          handleEquipPieceTier(parsedPiece.piece, parsedPiece.tier);
        }
        return;
      }

      const fullSetTier = itemId.startsWith('set_') ? def?.setTier : undefined;
      if (fullSetTier) {
        const res = onEquipArmorSet(fullSetTier);
        triggerActionFeedback(res.message);
        return;
      }
      if (itemId === 'knight_sword_set') {
        onWeaponModeChange('sword');
        const swTier = equippedGear.sword === 'none' ? 'lv1' : equippedGear.sword;
        triggerActionFeedback(`สวมใส่ ${SET_PIECE_NAMES_TH[swTier].sword} แล้ว`);
        return;
      }
      if (itemId === 'celestial_bow') {
        onWeaponModeChange('bow');
        const bwTier = equippedGear.bow === 'none' ? 'lv1' : equippedGear.bow;
        triggerActionFeedback(`สวมใส่ ${SET_PIECE_NAMES_TH[bwTier].bow} แล้ว`);
        return;
      }
      if (
        itemId === 'silver_plate_armor' ||
        itemId === 'knight_helm' ||
        itemId === 'knight_gauntlets' ||
        itemId === 'knight_greaves'
      ) {
        onToggleArmor();
        triggerActionFeedback(
          armorEquipped ? `ถอดชุดเกราะแสดงร่างปกติ` : `สวมใส่เกราะจากอุปกรณ์ที่เลือกแล้ว`,
        );
        return;
      }
      if (itemId === 'hp_potion' || itemId === 'divine_elixir') {
        if (playerHp >= playerMaxHp) {
          triggerActionFeedback('พลังชีวิตเต็ม 100% อยู่แล้ว');
          return;
        }
        const ok = onUseItem(itemId);
        triggerActionFeedback(ok ? `ใช้ ${def.nameTh} ฟื้นฟูพลังชีวิตแล้ว!` : 'ไม่มีไอเทมในกระเป๋า');
        return;
      }
      if (itemId === 'exp_potion' || itemId === 'mana_shard' || itemId === 'magic_scroll' || itemId === 'boss_core') {
        if (playerLevel >= 50) {
          triggerActionFeedback('เลเวลสูงสุด (Lv.50) แล้ว');
          return;
        }
        const ok = onUseItem(itemId);
        triggerActionFeedback(ok ? `ใช้ ${def.nameTh} รับ +${def.expValue ?? 0} EXP!` : 'ไม่สามารถใช้ได้ในขณะนี้');
        return;
      }
      if (itemId === 'ancient_key') {
        const ok = onUseItem(itemId);
        triggerActionFeedback(ok ? `ไขขุมทรัพย์รับ +120 ทอง และ +${def.expValue ?? 80} EXP!` : 'ไม่สามารถใช้ได้ในขณะนี้');
        return;
      }
      if (itemId === 'warp_scroll') {
        const ok = onUseItem('warp_scroll');
        triggerActionFeedback(
          ok ? 'กำลังวาร์ปกลับหมู่บ้านสเตมิน่า!' : 'ไม่สามารถใช้ใบวาร์ปได้ในขณะนี้',
        );
        if (ok) {
          setDetailOpen(false);
          onClose();
        }
        return;
      }
      if (itemId === 'transform_scroll') {
        const ok = onUseItem('transform_scroll');
        triggerActionFeedback(
          ok
            ? 'เปิดใช้ใบคัมภีร์แปลงร่าง (อยู่ได้ 10 นาที)!'
            : 'ไม่มีใบคัมภีร์แปลงร่างในกระเป๋า (ซื้อได้จากร้านค้า NPC)',
        );
        if (ok) {
          setDetailOpen(false);
          onClose();
        }
        return;
      }
      if (itemId === 'beast_trophy') {
        setDetailOpen(false);
        onOpenShop();
      }
    };

    const parsedSelectedPiece = parseGearPieceItemId(selectedItemId);
    const activeSlotForSwitch: GearPieceSlot | null =
      focusedSlot ?? parsedSelectedPiece?.piece ?? null;

    const rarityTextClass =
      selectedDef.rarity === 'legendary'
        ? 'text-rose-300'
        : selectedDef.rarity === 'epic'
          ? 'text-amber-300'
          : selectedDef.rarity === 'rare'
            ? 'text-emerald-300'
            : 'text-amber-100';

    const rarityBadgeClass =
      selectedDef.rarity === 'legendary'
        ? 'border-rose-400/70 bg-rose-950/80 text-rose-200'
        : selectedDef.rarity === 'epic'
          ? 'border-amber-400/70 bg-amber-950/80 text-amber-200'
          : selectedDef.rarity === 'rare'
            ? 'border-emerald-400/70 bg-emerald-950/80 text-emerald-200'
            : 'border-stone-500/60 bg-stone-900/90 text-stone-200';

    const ownedCount = getOwnedCount(selectedItemId);
    const selectedSetTier = selectedDef.setTier;
    const requiredLv = selectedSetTier ? ARMOR_SET_DEFS[selectedSetTier].requiredLevel : 1;
    const isLevelLockedSet = Boolean(selectedSetTier && playerLevel < requiredLv);
    const isEmptyPaperdollSlot = Boolean(focusedSlot && equippedGear[focusedSlot] === 'none');

    const isPieceEquipped = Boolean(
      parsedSelectedPiece && equippedGear[parsedSelectedPiece.piece] === parsedSelectedPiece.tier,
    );
    const isSelectedWeaponWieldingOther = Boolean(
      parsedSelectedPiece &&
        ((parsedSelectedPiece.piece === 'sword' && weaponMode !== 'sword') ||
          (parsedSelectedPiece.piece === 'bow' && weaponMode !== 'bow')),
    );
    const isFullSetItem = selectedItemId.startsWith('set_') && selectedSetTier !== undefined;
    const isSelectedSetEquipped = Boolean(
      isFullSetItem &&
        selectedSetTier &&
        armorEquipped &&
        equippedGear.helm === selectedSetTier &&
        equippedGear.armor === selectedSetTier &&
        equippedGear.arms === selectedSetTier &&
        equippedGear.boots === selectedSetTier,
    );

    const canUseSelected = parsedSelectedPiece
      ? isEmptyPaperdollSlot
        ? false
        : isPieceEquipped
          ? parsedSelectedPiece.piece === 'sword' || parsedSelectedPiece.piece === 'bow'
            ? isSelectedWeaponWieldingOther
            : true
          : ownsPieceTier(parsedSelectedPiece.piece, parsedSelectedPiece.tier) && !isLevelLockedSet
      : selectedSetTier !== undefined
        ? ownedCount > 0 && !isLevelLockedSet && !isSelectedSetEquipped
        : selectedDef.category === 'equipment' ||
          ((selectedItemId === 'hp_potion' ||
            selectedItemId === 'exp_potion' ||
            selectedItemId === 'divine_elixir' ||
            selectedItemId === 'warp_scroll' ||
            selectedItemId === 'transform_scroll' ||
            selectedItemId === 'ancient_key' ||
            selectedItemId === 'mana_shard' ||
            selectedItemId === 'magic_scroll' ||
            selectedItemId === 'boss_core') &&
            ownedCount > 0) ||
          (selectedItemId === 'beast_trophy' && ownedCount > 0);

    const primaryButtonLabel = parsedSelectedPiece
      ? isEmptyPaperdollSlot
        ? `ช่อง${PIECE_SLOT_LABEL_TH[parsedSelectedPiece.piece]}ว่างอยู่`
        : isPieceEquipped
          ? parsedSelectedPiece.piece === 'sword'
            ? isSelectedWeaponWieldingOther
              ? 'สวมใส่และถือดาบโล่'
              : 'สวมใส่และถือใช้งานอยู่'
            : parsedSelectedPiece.piece === 'bow'
              ? isSelectedWeaponWieldingOther
                ? 'สวมใส่และถือคันธนู'
                : 'สวมใส่และถือใช้งานอยู่'
              : `ถอด${PIECE_SLOT_LABEL_TH[parsedSelectedPiece.piece]}ออก`
          : isLevelLockedSet
            ? `ต้องการ Lv.${requiredLv} ขึ้นไป`
            : `สวมใส่${PIECE_SLOT_LABEL_TH[parsedSelectedPiece.piece]}`
      : selectedSetTier
        ? isSelectedSetEquipped
          ? 'กำลังสวมใส่ครบชุดอยู่'
          : isLevelLockedSet
            ? `ต้องการ Lv.${requiredLv} ขึ้นไป`
            : 'สวมใส่ทั้งชุด'
        : selectedItemId === 'knight_sword_set'
          ? weaponMode === 'sword'
            ? 'ถือดาบอยู่'
            : 'ถือดาบโล่'
          : selectedItemId === 'celestial_bow'
            ? weaponMode === 'bow'
              ? 'ถือธนูอยู่'
              : 'ถือคันธนู'
            : selectedItemId === 'beast_trophy'
              ? 'ไปร้านค้าเพื่อขาย'
              : selectedItemId === 'warp_scroll'
                ? 'วาร์ปกลับหมู่บ้าน'
                : selectedItemId === 'transform_scroll'
                  ? 'แปลงร่าง (10 นาที)'
                  : selectedItemId === 'ancient_key'
                    ? 'ใช้เปิดขุมทรัพย์'
                    : selectedItemId === 'exp_potion' ||
                        selectedItemId === 'mana_shard' ||
                        selectedItemId === 'magic_scroll' ||
                        selectedItemId === 'boss_core'
                      ? 'กดใช้รับ EXP'
                      : selectedDef.category === 'material'
                        ? 'ใช้ที่ NPC ช่างตีเหล็ก'
                        : 'กดใช้ฟื้นพลังทันที';

    const slotInspectorName = useMemo(() => {
      if (isEmptyPaperdollSlot && focusedSlot) {
        return `${PIECE_SLOT_LABEL_TH[focusedSlot]} · ยังไม่สวมใส่`;
      }
      if (parsedSelectedPiece) {
        return SET_PIECE_NAMES_TH[parsedSelectedPiece.tier][parsedSelectedPiece.piece];
      }
      return selectedDef.nameTh;
    }, [isEmptyPaperdollSlot, focusedSlot, parsedSelectedPiece, selectedDef.nameTh]);

    const selectedPieceUpgradeLv =
      parsedSelectedPiece && !isEmptyPaperdollSlot
        ? (inventory.gearUpgradeLevels?.[parsedSelectedPiece.tier]?.[parsedSelectedPiece.piece] ?? 0)
        : 0;

    const selectedPieceStats = useMemo(() => {
      if (!parsedSelectedPiece || isEmptyPaperdollSlot) return null;
      return getGearPieceStatContribution(
        parsedSelectedPiece.tier,
        parsedSelectedPiece.piece,
        selectedPieceUpgradeLv,
      );
    }, [parsedSelectedPiece, isEmptyPaperdollSlot, selectedPieceUpgradeLv]);

    const currentlyEquippedInSameSlot = useMemo(() => {
      if (!parsedSelectedPiece) return null;
      const eqTier = equippedGear[parsedSelectedPiece.piece];
      if (eqTier === 'none') return null;
      const upg = inventory.gearUpgradeLevels?.[eqTier]?.[parsedSelectedPiece.piece] ?? 0;
      return {
        tier: eqTier,
        name: SET_PIECE_NAMES_TH[eqTier][parsedSelectedPiece.piece],
        upgradeLv: upg,
        stats: getGearPieceStatContribution(eqTier, parsedSelectedPiece.piece, upg),
      };
    }, [parsedSelectedPiece, equippedGear, inventory.gearUpgradeLevels]);

    const availableSlotTiers: GearSlotTier[] =
      activeSlotForSwitch === 'sword' || activeSlotForSwitch === 'bow'
        ? [...ARMOR_SET_ORDER]
        : ['none', ...ARMOR_SET_ORDER];

    const detailedLore = useMemo(
      () => getDetailedItemLore(selectedItemId, inventory, playerMaxHp),
      [selectedItemId, inventory, playerMaxHp],
    );

    const isEquipmentItem =
      Boolean(parsedSelectedPiece) || Boolean(selectedSetTier) || selectedDef.category === 'equipment';

    return (
      <div
        className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2 sm:p-4"
        onPointerDown={(e) => {
          e.stopPropagation();
          if (e.target === e.currentTarget && !detailOpen) onClose();
        }}
        role="dialog"
        aria-modal="true"
        aria-label="หน้าต่างกระเป๋าและอุปกรณ์อัศวิน 8 ชิ้น"
      >
        <div
          className="relative aspect-video w-[min(94vw,152dvh)] max-w-[1000px] select-none drop-shadow-[0_22px_48px_rgba(0,0,0,0.95)]"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <img
            src={resolveAssetUrl('/ui/bag-window.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className="pointer-events-none block h-full w-full select-none object-contain"
          />

          {/* Top-Right Ornate Bronze Close Rosette (X) */}
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างกระเป๋า"
            className="tactile-hud-btn absolute left-[89.5%] top-[11.2%] h-[10.8%] w-[6.2%] rounded-full transition-colors hover:bg-amber-300/20 hover:ring-2 hover:ring-amber-300/65 focus-visible:outline-2 focus-visible:outline-amber-300"
          />

          {/* Left Panel Top: Knight Combat Stats + Visual Armor Toggle */}
          <div className="absolute left-[7.8%] top-[18.2%] flex w-[39.4%] items-center justify-between gap-1 rounded border border-amber-500/25 bg-stone-950/85 px-2 py-0.5 text-[clamp(7px,0.92vw,10.5px)] font-bold text-amber-100">
            <span className="flex items-center gap-1 whitespace-nowrap text-amber-300">
              <Shield className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Lv.{playerLevel}</span>
              <span
                className="hidden min-[540px]:inline text-[clamp(6.5px,0.85vw,9.5px)]"
                style={{ color: activeSetDef.accentColor }}
              >
                · {activeSetDef.shortName}
              </span>
              {isDivine && <Sparkles className="h-3 w-3 text-sky-300" aria-hidden="true" />}
            </span>
            <span className="whitespace-nowrap tabular-nums text-emerald-200">
              HP {playerHp}/{playerMaxHp}
            </span>
            <span className="whitespace-nowrap tabular-nums text-amber-200">
              ATK {playerAtk} · DEF {playerDef}
            </span>
            <button
              type="button"
              onClick={() => {
                onToggleArmor();
                triggerActionFeedback(
                  armorEquipped ? 'แสดงร่างปกติ (ไม่สวมเกราะ)' : 'เปิดแสดงผลชิ้นเกราะ 3D',
                );
              }}
              className="pointer-events-auto rounded border border-amber-400/45 bg-stone-900 px-1.5 py-0.5 text-[clamp(6.5px,0.78vw,9px)] font-extrabold text-amber-200 hover:brightness-115"
            >
              {armorEquipped ? 'แสดงเกราะ' : 'ร่างปกติ'}
            </button>
          </div>

          {/* Left Panel: 8 Independent Equipment Slots */}
          {EQUIP_SLOTS.map((slot) => {
            const slotTier = equippedGear[slot.slotId];
            const isNone = slotTier === 'none';
            const displayTier: ArmorSetTier = isNone ? 'lv1' : slotTier;
            const pieceItemId = makeGearPieceItemId(displayTier, slot.slotId);
            const isWeaponSlot = slot.slotId === 'sword' || slot.slotId === 'bow';
            const isActiveWeapon =
              (slot.slotId === 'sword' && weaponMode === 'sword') ||
              (slot.slotId === 'bow' && weaponMode === 'bow');
            const selected =
              focusedSlot === slot.slotId ||
              (!focusedSlot && selectedItemId === pieceItemId);
            const pieceName = isNone
              ? `${PIECE_SLOT_LABEL_TH[slot.slotId]} (ยังไม่ได้ใส่)`
              : SET_PIECE_NAMES_TH[displayTier][slot.slotId];
            const slotUpgLv = isNone ? 0 : (inventory.gearUpgradeLevels?.[displayTier]?.[slot.slotId] ?? 0);

            const tierRingClass =
              slotTier === 'lv50'
                ? 'bg-rose-950/65 ring-1 ring-rose-400/80 hover:brightness-115'
                : slotTier === 'lv40'
                  ? 'bg-amber-950/65 ring-1 ring-amber-300/80 hover:brightness-115'
                  : slotTier === 'lv30'
                    ? 'bg-purple-950/60 ring-1 ring-purple-300/75 hover:brightness-115'
                    : slotTier === 'lv20'
                      ? 'bg-sky-950/60 ring-1 ring-sky-300/75 hover:brightness-115'
                      : slotTier === 'lv10'
                        ? 'bg-emerald-950/55 ring-1 ring-emerald-300/65 hover:brightness-115'
                        : 'bg-amber-950/55 hover:bg-amber-400/15';

            const tierTagTextClass =
              slotTier === 'lv50'
                ? 'text-rose-300'
                : slotTier === 'lv40'
                  ? 'text-amber-300'
                  : slotTier === 'lv30'
                    ? 'text-purple-300'
                    : slotTier === 'lv20'
                      ? 'text-sky-300'
                      : slotTier === 'lv10'
                        ? 'text-emerald-300'
                        : isNone
                          ? 'text-stone-400'
                          : 'text-slate-200';

            return (
              <button
                key={slot.slotId}
                type="button"
                onClick={() => {
                  setFocusedSlot(slot.slotId);
                  setSelectedItemId(pieceItemId);
                  setDetailOpen(true);
                }}
                aria-label={pieceName}
                className={`tactile-hud-btn absolute flex items-center justify-center rounded-[2px] p-[0.35%] transition-all ${
                  selected
                    ? 'bg-amber-400/20 ring-2 ring-amber-300'
                    : isWeaponSlot && isActiveWeapon
                      ? 'bg-sky-950/55 ring-1 ring-sky-300/80'
                      : isNone
                        ? 'bg-transparent hover:bg-amber-300/12'
                        : !armorEquipped && !isWeaponSlot && slot.slotId !== 'ring' && slot.slotId !== 'neck'
                          ? 'bg-stone-950/65 opacity-60 grayscale hover:opacity-90'
                          : tierRingClass
                }`}
                style={{
                  left: slot.leftPct,
                  top: slot.topPct,
                  width: slot.widthPct,
                  height: slot.heightPct,
                }}
              >
                {!isNone && (
                  <BagItemIcon
                    itemId={pieceItemId}
                    equippedSet={displayTier}
                    className="h-full w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                  />
                )}
                {slotUpgLv > 0 && (
                  <span
                    className={`pointer-events-none absolute right-0 top-0 rounded-bl px-0.5 text-[clamp(5.5px,0.68vw,8px)] font-black leading-tight ${
                      slotUpgLv >= 15
                        ? 'bg-amber-400 text-stone-950'
                        : slotUpgLv >= 13
                          ? 'bg-orange-600 text-white'
                          : slotUpgLv >= 8
                            ? 'bg-sky-500 text-stone-950'
                            : 'bg-stone-900/95 text-amber-200'
                    }`}
                  >
                    +{slotUpgLv}
                  </span>
                )}
                {(!isNone || (isWeaponSlot && isActiveWeapon)) && (
                  <span
                    className={`pointer-events-none absolute bottom-0 right-0 rounded-tl bg-stone-950/92 px-1 text-[clamp(5.5px,0.66vw,8px)] font-extrabold leading-tight ${tierTagTextClass}`}
                  >
                    {isWeaponSlot && isActiveWeapon ? 'ใช้' : slotTier.replace('lv', '')}
                  </span>
                )}
              </button>
            );
          })}

          {/* Left Panel Lower-Left Open Zone: Quick Summary + Open Centered Detail Button */}
          <div
            className="absolute left-[7.6%] top-[63.5%] flex h-[20.2%] w-[17.6%] flex-col justify-between gap-1 overflow-hidden rounded-md border border-amber-400/60 bg-stone-950/90 p-1.5 shadow-[inset_0_1px_0_rgba(255,220,140,0.22),0_4px_12px_rgba(0,0,0,0.75)]"
            style={{
              backgroundImage: `linear-gradient(rgba(16, 12, 9, 0.72), rgba(16, 12, 9, 0.78)), url('${resolveAssetUrl('/ui/modal-mid.webp')}')`,
              backgroundSize: '100% 100%',
              backgroundRepeat: 'no-repeat',
            }}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <div className="h-[clamp(20px,2.4vw,28px)] w-[clamp(20px,2.4vw,28px)] shrink-0 rounded border border-amber-400/45 bg-stone-900 p-0.5">
                <BagItemIcon itemId={selectedItemId} equippedSet={equippedSet} />
              </div>
              <div className="min-w-0 flex-1">
                <div className={`truncate text-[clamp(7.5px,0.92vw,10.5px)] font-extrabold leading-tight ${rarityTextClass}`}>
                  {slotInspectorName}
                </div>
                <div className="truncate text-[clamp(6.2px,0.74vw,8.5px)] text-amber-200/80">
                  {selectedPieceUpgradeLv > 0 ? `ตีบวก +${selectedPieceUpgradeLv}` : `จำนวน x${ownedCount}`}
                </div>
              </div>
            </div>

            <div className="line-clamp-2 text-[clamp(6px,0.72vw,8.5px)] leading-tight text-amber-100/80">
              {actionHint ?? 'แตะไอเทมในกระเป๋าเพื่อเปิดหน้าต่างรายละเอียด'}
            </div>

            <button
              type="button"
              onClick={() => setDetailOpen(true)}
              className="knight-btn inline-flex w-full shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded border border-amber-300/80 bg-gradient-to-b from-amber-700 to-amber-950 px-1.5 py-0.5 text-[clamp(6.8px,0.82vw,9.5px)] font-extrabold text-amber-100 hover:brightness-110"
            >
              <Eye className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span>เปิดดูรายละเอียด</span>
            </button>
          </div>

          {/* Right Panel Header: 200-Slot Capacity Indicator */}
          <div className="pointer-events-none absolute left-[53.45%] top-[30.6%] flex w-[36.3%] items-center justify-between rounded border border-amber-500/35 bg-stone-950/88 px-2 py-0.5 text-[clamp(6.5px,0.78vw,9.5px)] font-extrabold text-amber-200">
            <span className="tabular-nums">
              ช่องเก็บของ {bagEntries.length}/{MAX_BAG_SLOTS}
            </span>
            <span className="text-amber-200/70">แตะไอเทมเพื่อดูรายละเอียด / สวมใส่</span>
          </div>

          {/* Right Panel: 200-Slot Scrollable (7 columns) Inventory Viewport */}
          <div
            className="bag-scroll pointer-events-auto absolute left-[53.45%] top-[35.5%] h-[45.6%] w-[36.3%] touch-pan-y overflow-y-auto overscroll-contain rounded border border-amber-500/40 bg-[#100d0b]/86 p-[0.65%] shadow-[inset_0_2px_10px_rgba(0,0,0,0.88)]"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={`ตารางช่องเก็บของ ${MAX_BAG_SLOTS} ช่อง แบบเลื่อนได้`}
          >
            <div className="grid grid-cols-7 gap-[clamp(3px,0.42vw,5px)]">
              {Array.from({ length: MAX_BAG_SLOTS }, (_, idx) => {
                const entry = entryBySlot.get(idx);
                const isSelected = entry ? !focusedSlot && selectedItemId === entry.itemId : false;
                const entryDef = entry ? BAG_ITEM_DEFS[entry.itemId] : null;
                const entrySetReq = entryDef?.setTier ? ARMOR_SET_DEFS[entryDef.setTier].requiredLevel : 0;
                const entryLocked = entrySetReq > 0 && playerLevel < entrySetReq;
                const entryParsed = entry ? parseGearPieceItemId(entry.itemId) : null;
                const entryUpgLv = entryParsed
                  ? (inventory.gearUpgradeLevels?.[entryParsed.tier]?.[entryParsed.piece] ?? 0)
                  : 0;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!entry}
                    onClick={() => {
                      if (!entry) return;
                      setFocusedSlot(null);
                      setSelectedItemId(entry.itemId);
                      setDetailOpen(true);
                    }}
                    aria-label={
                      entry
                        ? `${BAG_ITEM_DEFS[entry.itemId]?.nameTh ?? entry.itemId} จำนวน ${entry.count}`
                        : `ช่องเก็บของว่าง ${idx + 1}`
                    }
                    className={`tactile-hud-btn relative flex aspect-square w-full items-center justify-center rounded-[3px] border p-[6%] transition-all ${
                      entry
                        ? isSelected
                          ? 'border-amber-300 bg-amber-300/20 ring-1 ring-amber-300'
                          : entryLocked
                            ? 'border-rose-500/40 bg-stone-900/80 opacity-70 hover:bg-rose-400/15'
                            : 'border-amber-500/35 bg-stone-900/80 hover:border-amber-300/70 hover:bg-amber-300/12'
                        : 'cursor-default border-amber-700/20 bg-stone-950/55'
                    }`}
                  >
                    {entry && (
                      <>
                        <BagItemIcon
                          itemId={entry.itemId}
                          equippedSet={equippedSet}
                          className="h-full w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
                        />
                        {entry.count > 1 && (
                          <span className="font-display pointer-events-none absolute -bottom-0.5 right-0 rounded bg-stone-950/92 px-0.5 text-[clamp(6px,0.75vw,9px)] font-extrabold leading-tight tabular-nums text-amber-100">
                            {entry.count}
                          </span>
                        )}
                        {entryUpgLv > 0 && (
                          <span className="pointer-events-none absolute right-0 top-0 rounded-bl bg-amber-500/95 px-0.5 text-[clamp(5px,0.62vw,7.5px)] font-black text-stone-950">
                            +{entryUpgLv}
                          </span>
                        )}
                        {entry.equipped && (
                          <span className="pointer-events-none absolute left-0 top-0 rounded-br bg-emerald-950/95 px-1 text-[clamp(5px,0.64vw,8px)] font-extrabold text-emerald-300">
                            ใช้
                          </span>
                        )}
                        {entryLocked && (
                          <span className="pointer-events-none absolute bottom-0 left-0 rounded-tr bg-rose-950/95 px-0.5 text-[clamp(5px,0.62vw,7.5px)] font-extrabold text-rose-200">
                            Lv.{entrySetReq}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom-Right Gold Coin Bar Display */}
          <div className="pointer-events-none absolute left-[59.4%] top-[87.6%] flex h-[6.1%] w-[13.0%] items-center justify-end px-2.5">
            <span className="font-display truncate text-[clamp(9px,1.15vw,13.5px)] font-extrabold tabular-nums text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
              {inventory.gold.toLocaleString()}
            </span>
          </div>

          {/* Bottom-Right Cash Currency Bar Display */}
          <div className="pointer-events-none absolute left-[75.5%] top-[87.6%] flex h-[6.1%] w-[12.5%] items-center justify-end px-2.5">
            <span className="font-display truncate text-[clamp(9px,1.15vw,13.5px)] font-extrabold tabular-nums text-emerald-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
              0
            </span>
          </div>
        </div>

        {/* Centered Large Item Details Popup Modal */}
        {detailOpen && (
          <div
            className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-[2px] sm:p-5"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget) setDetailOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label={`รายละเอียดไอเทม ${slotInspectorName}`}
          >
            <div
              className="flex max-h-[88dvh] w-[min(94vw,540px)] flex-col overflow-hidden rounded-2xl border-2 border-amber-400/75 bg-[#120e0b] text-amber-50 shadow-[0_24px_64px_rgba(0,0,0,0.95)]"
              style={{
                backgroundImage: `linear-gradient(rgba(16, 12, 9, 0.90), rgba(14, 10, 8, 0.96)), url('${resolveAssetUrl('/ui/modal-mid.webp')}')`,
                backgroundSize: 'cover',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-amber-500/30 bg-stone-950/75 px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-amber-400/60 bg-stone-900/95 p-1.5 shadow-inner">
                    <BagItemIcon
                      itemId={selectedItemId}
                      equippedSet={selectedSetTier ?? equippedSet}
                      className="h-full w-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
                    />
                    {selectedPieceUpgradeLv > 0 && (
                      <span className="absolute -right-1.5 -top-1.5 rounded-md border border-amber-200/80 bg-amber-500 px-1.5 py-0.5 text-[11px] font-black leading-none text-stone-950 shadow">
                        +{selectedPieceUpgradeLv}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className={`font-display text-base font-black leading-snug sm:text-lg ${rarityTextClass}`}>
                      {slotInspectorName}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className={`rounded-md border px-2 py-0.5 ${rarityBadgeClass}`}>
                        {RARITY_LABEL_TH[selectedDef.rarity]}
                      </span>
                      <span className="rounded-md border border-amber-500/35 bg-stone-900/90 px-2 py-0.5 text-amber-200/90">
                        {CATEGORY_LABEL_TH[selectedDef.category]}
                      </span>
                      {selectedSetTier && (
                        <span
                          className={`rounded-md border px-2 py-0.5 ${
                            isLevelLockedSet
                              ? 'border-rose-400/60 bg-rose-950/80 text-rose-200'
                              : 'border-emerald-400/50 bg-emerald-950/70 text-emerald-200'
                          }`}
                        >
                          กำหนด Lv.{requiredLv}+
                        </span>
                      )}
                      {!isEmptyPaperdollSlot && (
                        <span className="rounded-md border border-stone-600/60 bg-stone-900/85 px-2 py-0.5 tabular-nums text-amber-100">
                          ในกระเป๋า x{ownedCount.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailOpen(false)}
                  aria-label="ปิดหน้าต่างรายละเอียด"
                  className="shrink-0 rounded-lg border border-amber-500/35 bg-stone-900/90 p-1.5 text-amber-200 transition-colors hover:border-amber-300 hover:bg-amber-400/15"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div
                className="bag-scroll flex-1 space-y-3 overflow-y-auto px-4 py-3.5 sm:px-5"
                onWheel={(e) => e.stopPropagation()}
              >
                {/* Paperdoll Tier Switcher if opened from an equipment slot */}
                {activeSlotForSwitch && (
                  <div className="rounded-xl border border-amber-500/30 bg-stone-950/75 p-3">
                    <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-amber-200">
                      <span>สลับระดับอุปกรณ์ช่อง{PIECE_SLOT_LABEL_TH[activeSlotForSwitch]}</span>
                      <span className="text-[11px] font-semibold text-amber-100/70">
                        กำลังใส่: {TIER_PILL_LABEL[equippedGear[activeSlotForSwitch]]}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableSlotTiers.map((tierOption) => {
                        const active = equippedGear[activeSlotForSwitch] === tierOption;
                        const owned =
                          tierOption === 'none' || ownsPieceTier(activeSlotForSwitch, tierOption);
                        const reqLv =
                          tierOption === 'none' ? 1 : ARMOR_SET_DEFS[tierOption].requiredLevel;
                        const lvOk = playerLevel >= reqLv;
                        const enabled = owned && lvOk;

                        return (
                          <button
                            key={tierOption}
                            type="button"
                            disabled={!enabled}
                            onClick={() => handleEquipPieceTier(activeSlotForSwitch, tierOption)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold transition-colors ${
                              active
                                ? 'border-amber-300 bg-amber-500 text-stone-950 shadow'
                                : enabled
                                  ? 'border-amber-500/45 bg-stone-900 text-amber-100 hover:border-amber-300 hover:bg-stone-800'
                                  : 'cursor-not-allowed border-stone-700/50 bg-stone-950/80 text-stone-500'
                            }`}
                          >
                            {TIER_PILL_LABEL[tierOption]}
                            {!owned ? ' (ยังไม่มี)' : !lvOk ? ` (Lv.${reqLv})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Exact Stat Breakdown for Individual Gear Piece */}
                {selectedPieceStats && parsedSelectedPiece && (
                  <div className="rounded-xl border border-emerald-500/30 bg-stone-950/80 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
                        <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ค่าสถานะอุปกรณ์ (คำนวณตรงตามระบบจริง)</span>
                      </span>
                      {selectedPieceUpgradeLv > 0 && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-extrabold text-amber-300">
                          รวมโบนัสตีบวก +{selectedPieceUpgradeLv}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-900/80 px-2.5 py-1.5">
                        <span className="flex items-center gap-1 text-emerald-200/85">
                          <Heart className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          <span>พลังชีวิต HP</span>
                        </span>
                        <span className="font-extrabold tabular-nums text-emerald-300">
                          +{formatStatNum(selectedPieceStats.totalHp)}
                          {selectedPieceStats.upgradeHp > 0 && (
                            <span className="ml-1 text-[10px] text-amber-300">
                              (+{selectedPieceStats.upgradeHp})
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-900/80 px-2.5 py-1.5">
                        <span className="flex items-center gap-1 text-amber-200/85">
                          <Swords className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                          <span>พลังโจมตี ATK</span>
                        </span>
                        <span className="font-extrabold tabular-nums text-amber-300">
                          +{selectedPieceStats.totalAtkPct}%
                          {selectedPieceStats.totalAtkFlat > 0 && ` +${selectedPieceStats.totalAtkFlat}`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-900/80 px-2.5 py-1.5">
                        <span className="flex items-center gap-1 text-sky-200/85">
                          <Shield className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                          <span>พลังป้องกัน DEF</span>
                        </span>
                        <span className="font-extrabold tabular-nums text-sky-300">
                          +{formatStatNum(selectedPieceStats.totalDef)}
                          {selectedPieceStats.upgradeDef > 0 && (
                            <span className="ml-1 text-[10px] text-amber-300">
                              (+{selectedPieceStats.upgradeDef})
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-900/80 px-2.5 py-1.5">
                        <span className="flex items-center gap-1 text-rose-200/85">
                          <Zap className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                          <span>คริติคอล CRIT</span>
                        </span>
                        <span className="font-extrabold tabular-nums text-rose-300">
                          +{selectedPieceStats.totalCritPct}%
                        </span>
                      </div>
                    </div>

                    {currentlyEquippedInSameSlot &&
                      currentlyEquippedInSameSlot.tier !== parsedSelectedPiece.tier && (
                        <div className="mt-2.5 rounded-lg border border-amber-500/25 bg-stone-900/75 px-2.5 py-1.5 text-[11px] text-amber-100/85">
                          <span className="font-bold text-amber-300">ที่สวมใส่อยู่ในช่องนี้: </span>
                          <span>
                            {currentlyEquippedInSameSlot.name}
                            {currentlyEquippedInSameSlot.upgradeLv > 0
                              ? ` (+${currentlyEquippedInSameSlot.upgradeLv})`
                              : ''}
                          </span>
                          <span className="ml-1.5 text-amber-200/70 tabular-nums">
                            [HP +{formatStatNum(currentlyEquippedInSameSlot.stats.totalHp)} · ATK +{currentlyEquippedInSameSlot.stats.totalAtkPct}%
                            {currentlyEquippedInSameSlot.stats.totalAtkFlat > 0
                              ? ` +${currentlyEquippedInSameSlot.stats.totalAtkFlat}`
                              : ''} · DEF +{formatStatNum(currentlyEquippedInSameSlot.stats.totalDef)}]
                          </span>
                        </div>
                      )}

                    {!armorEquipped &&
                      (parsedSelectedPiece.piece === 'helm' ||
                        parsedSelectedPiece.piece === 'armor' ||
                        parsedSelectedPiece.piece === 'arms' ||
                        parsedSelectedPiece.piece === 'boots') && (
                        <div className="mt-2 rounded-lg border border-amber-500/35 bg-amber-950/45 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200">
                          โหมดซ่อนเกราะ 3D เปิดอยู่ — ค่าพลังของเกราะส่วนหัว/ตัว/แขน/ขา จะแสดงผลเมื่อกดเปิด "แสดงเกราะ"
                        </div>
                      )}
                  </div>
                )}

                {/* Full Set Stat Breakdown */}
                {isFullSetItem && selectedSetTier && (
                  <div className="rounded-xl border border-amber-400/35 bg-stone-950/80 p-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-amber-300">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>โบนัสรวมครบทั้งเซ็ต ({ARMOR_SET_DEFS[selectedSetTier].shortName})</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg border border-stone-800 bg-stone-900/80 px-2.5 py-1.5 font-bold text-emerald-300 tabular-nums">
                        HP สูงสุด +{ARMOR_SET_DEFS[selectedSetTier].hpBonus}
                      </div>
                      <div className="rounded-lg border border-stone-800 bg-stone-900/80 px-2.5 py-1.5 font-bold text-amber-300 tabular-nums">
                        พลังโจมตี ATK ×{ARMOR_SET_DEFS[selectedSetTier].atkMultiplier.toFixed(2)}
                      </div>
                      <div className="rounded-lg border border-stone-800 bg-stone-900/80 px-2.5 py-1.5 font-bold text-sky-300 tabular-nums">
                        พลังป้องกัน DEF +{ARMOR_SET_DEFS[selectedSetTier].defBonus}
                      </div>
                      <div className="rounded-lg border border-stone-800 bg-stone-900/80 px-2.5 py-1.5 font-bold text-rose-300 tabular-nums">
                        อัตราคริติคอล +{Math.round(ARMOR_SET_DEFS[selectedSetTier].critChanceBonus * 100)}%
                      </div>
                    </div>
                  </div>
                )}

                {/* Detailed Description */}
                <div className="rounded-xl border border-amber-500/25 bg-stone-950/70 p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                    <Info className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    <span>รายละเอียดไอเทม</span>
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-amber-100/90">
                    {detailedLore.map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400/80" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>

                  {(selectedDef.buyGold !== undefined || selectedDef.sellGold !== undefined) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-amber-500/20 pt-2 text-[11px] font-bold text-amber-200/85 tabular-nums">
                      {selectedDef.buyGold !== undefined && (
                        <span className="flex items-center gap-1">
                          <Coins className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                          <span>ราคาซื้อร้าน NPC: {selectedDef.buyGold.toLocaleString()} G</span>
                        </span>
                      )}
                      {selectedDef.sellGold !== undefined && (
                        <span className="flex items-center gap-1 text-emerald-300">
                          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ราคาขายคืนร้าน: {selectedDef.sellGold.toLocaleString()} G</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {actionHint && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/70 px-3 py-2 text-xs font-bold text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                    <span>{actionHint}</span>
                  </div>
                )}
              </div>

              {/* Action Footer */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-amber-500/30 bg-stone-950/85 px-4 py-3 sm:px-5">
                <button
                  type="button"
                  onClick={() => setDetailOpen(false)}
                  className="rounded-xl border border-stone-600/80 bg-stone-900 px-4 py-2 text-xs font-extrabold text-amber-100 hover:border-amber-400/60 hover:bg-stone-800 sm:text-sm"
                >
                  ปิดหน้าต่าง
                </button>

                {!isEmptyPaperdollSlot && (
                  <button
                    type="button"
                    disabled={!canUseSelected}
                    onClick={() => handlePrimaryAction(selectedItemId)}
                    className={`knight-btn inline-flex min-w-[160px] items-center justify-center gap-2 rounded-xl border px-5 py-2 text-xs font-black shadow-lg transition-all sm:text-sm ${
                      canUseSelected
                        ? isPieceEquipped &&
                          parsedSelectedPiece &&
                          parsedSelectedPiece.piece !== 'sword' &&
                          parsedSelectedPiece.piece !== 'bow'
                          ? 'border-rose-300/80 bg-gradient-to-b from-rose-700 to-rose-950 text-rose-50 hover:brightness-110'
                          : isEquipmentItem
                            ? 'border-amber-200/90 bg-gradient-to-b from-amber-400 via-amber-500 to-amber-700 text-stone-950 hover:brightness-110'
                            : 'border-emerald-300/85 bg-gradient-to-b from-emerald-600 to-emerald-900 text-emerald-50 hover:brightness-110'
                        : 'cursor-not-allowed border-stone-700 bg-stone-900 text-stone-500 opacity-65'
                    }`}
                  >
                    {isLevelLockedSet ? (
                      <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : isEquipmentItem ? (
                      <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{primaryButtonLabel}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  },
);
