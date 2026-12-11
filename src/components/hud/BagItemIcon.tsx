import React from 'react';
import {
  DIVINE_ELIXIR_ICON_URL,
  resolveAssetUrl,
  TRANSFORM_SCROLL_ICON_URL,
} from '../../config/assetManifest';
import {
  BAG_ITEM_DEFS,
  type BagItemId,
  getSetPieceIconPath,
  parseGearPieceItemId,
  type SetPieceKey,
} from '../../game/inventory';
import type { ArmorSetTier } from '../../game/progression';

interface BagItemIconProps {
  itemId: BagItemId;
  equippedSet?: ArmorSetTier;
  className?: string;
}

const EQUIP_ICON_PIECE: Partial<Record<BagItemId, SetPieceKey>> = {
  knight_helm: 'helm',
  silver_plate_armor: 'armor',
  knight_gauntlets: 'arms',
  knight_greaves: 'boots',
  lion_ring: 'ring',
  aether_pendant: 'neck',
  knight_sword_set: 'sword',
  celestial_bow: 'bow',
};

export const BagItemIcon: React.FC<BagItemIconProps> = React.memo(
  ({ itemId, equippedSet = 'lv1', className = 'h-full w-full' }) => {
    const parsedPiece = parseGearPieceItemId(itemId);
    if (parsedPiece) {
      return (
        <img
          src={resolveAssetUrl(getSetPieceIconPath(parsedPiece.tier, parsedPiece.piece))}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          className={`${className} select-none object-contain`}
        />
      );
    }

    const fullSetTier = itemId.startsWith('set_') ? BAG_ITEM_DEFS[itemId]?.setTier : undefined;
    if (fullSetTier) {
      return (
        <img
          src={resolveAssetUrl(getSetPieceIconPath(fullSetTier, 'armor'))}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          className={`${className} select-none object-contain`}
        />
      );
    }

    const piece = EQUIP_ICON_PIECE[itemId];
    if (piece) {
      return (
        <img
          src={resolveAssetUrl(getSetPieceIconPath(equippedSet, piece))}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          className={`${className} select-none object-contain`}
        />
      );
    }

    switch (itemId) {
      case 'hp_potion':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/hp-potion.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'exp_potion':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/exp-potion.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'ancient_key':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/ancient-key.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'mana_shard':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/magic-gem.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'magic_scroll':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/magic-scroll.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'warp_scroll':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/warp-scroll.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'transform_scroll':
        return (
          <img
            src={resolveAssetUrl(TRANSFORM_SCROLL_ICON_URL)}
            alt="ใบคัมภีร์แปลงร่าง"
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'divine_elixir':
        return (
          <img
            src={resolveAssetUrl(DIVINE_ELIXIR_ICON_URL)}
            alt="ยาเซราฟิมสวรรค์"
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'beast_trophy':
        return (
          <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
            <path
              d="M13 13C19 10 27 11 35 17C30 22 29 31 33 40C24 38 17 31 13 13Z"
              fill="#fef3c7"
              stroke="#92400e"
              strokeWidth="1.8"
            />
            <path d="M11 11L19 10L16 18L10 15L11 11Z" fill="#b45309" stroke="#fde68a" strokeWidth="1.2" />
            <path d="M22 19C23 25 25 30 28 35" stroke="#d97706" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
          </svg>
        );

      case 'crystal_seal':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/crystal-seal-ore.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'upgrade_stone_normal':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/upgrade-stone-normal.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'upgrade_stone_high':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/upgrade-stone-high.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'upgrade_stone_super':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/upgrade-stone-super.webp')}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'mining_gloves':
        return (
          <img
            src={resolveAssetUrl('/ui/drops/mining-gloves.webp')}
            alt="ถุงมือขุดแร่"
            draggable={false}
            referrerPolicy="no-referrer"
            className={`${className} select-none object-contain`}
          />
        );

      case 'boss_core':
      default:
        return (
          <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
            <defs>
              <radialGradient id="coreGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="45%" stopColor="#f97316" />
                <stop offset="100%" stopColor="#7c2d12" />
              </radialGradient>
            </defs>
            <polygon
              points="24,4 32,12 43,16 37,27 40,39 28,37 24,45 20,37 8,39 11,27 5,16 16,12"
              fill="#451a03"
              stroke="#fbbf24"
              strokeWidth="1.5"
            />
            <circle cx="24" cy="24" r="11" fill="url(#coreGrad)" stroke="#fde047" strokeWidth="1.6" />
            <path d="M24 16L27 24L24 32L21 24L24 16Z" fill="#fffbeb" />
          </svg>
        );
    }
  },
);
