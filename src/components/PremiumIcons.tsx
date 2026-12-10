import {
  AlertCircle,
  BarChart3,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  Headset,
  Home,
  Languages,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RotateCw,
  Settings,
  ShieldCheck,
  Smartphone,
  TicketPercent,
  User,
  Wallet,
  X,
} from 'lucide-react';

interface IconProps {
  className?: string;
}

export function IconChevronBack({ className = 'h-6 w-6' }: IconProps) {
  return <ChevronLeft className={className} strokeWidth={2.2} aria-hidden="true" />;
}

export function IconChevronForward({ className = 'h-6 w-6' }: IconProps) {
  return <ChevronRight className={className} strokeWidth={2.2} aria-hidden="true" />;
}

export function IconHeadset({ className = 'h-5 w-5' }: IconProps) {
  return <Headset className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconPhone({ className = 'h-[19px] w-[19px]' }: IconProps) {
  return <Smartphone className={className} strokeWidth={1.9} aria-hidden="true" />;
}

export function IconLock({ className = 'h-[19px] w-[19px]' }: IconProps) {
  return <Lock className={className} strokeWidth={1.9} aria-hidden="true" />;
}

export function IconShieldCode({ className = 'h-[19px] w-[19px]' }: IconProps) {
  return <ShieldCheck className={className} strokeWidth={1.9} aria-hidden="true" />;
}

export function IconEyeOpen({ className = 'h-[19px] w-[19px]' }: IconProps) {
  return <Eye className={className} strokeWidth={1.9} aria-hidden="true" />;
}

export function IconEyeClosed({ className = 'h-[19px] w-[19px]' }: IconProps) {
  return <EyeOff className={className} strokeWidth={1.9} aria-hidden="true" />;
}

export function IconCheck({ className = 'h-3.5 w-3.5' }: IconProps) {
  return <Check className={className} strokeWidth={2.6} aria-hidden="true" />;
}

export function IconClose({ className = 'h-4 w-4' }: IconProps) {
  return <X className={className} strokeWidth={2.2} aria-hidden="true" />;
}

export function IconChevronDown({ className = 'h-3.5 w-3.5' }: IconProps) {
  return <ChevronDown className={className} strokeWidth={2.2} aria-hidden="true" />;
}

export function IconLogout({ className = 'h-5 w-5' }: IconProps) {
  return <LogOut className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconRefresh({ className = 'h-4 w-4' }: IconProps) {
  return <RotateCw className={className} strokeWidth={2.1} aria-hidden="true" />;
}

export function IconAlert({ className = 'h-4 w-4' }: IconProps) {
  return <AlertCircle className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconSpinner({ className = 'h-4 w-4' }: IconProps) {
  return <Loader2 className={`animate-spin ${className}`} strokeWidth={2.3} aria-hidden="true" />;
}

export function IconFlag({ lang }: { lang: 'bn' | 'en' }) {
  if (lang === 'bn') {
    return (
      <span
        aria-hidden="true"
        className="relative inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[#006A4E] ring-1 ring-black/10"
      >
        <span className="h-2.5 w-2.5 -translate-x-[1px] rounded-full bg-[#F42A41]" />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1E3A8A] ring-1 ring-black/10"
    >
      <span className="absolute inset-x-0 h-[5px] bg-white" />
      <span className="absolute inset-y-0 w-[5px] bg-white" />
      <span className="absolute inset-x-0 h-[2.5px] bg-[#DC2626]" />
      <span className="absolute inset-y-0 w-[2.5px] bg-[#DC2626]" />
    </span>
  );
}

export function IconAllGames({ className = 'h-5 w-5' }: IconProps) {
  return <LayoutGrid className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconWallet({ className = 'h-4 w-4' }: IconProps) {
  return <Wallet className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconPlus({ className = 'h-4 w-4' }: IconProps) {
  return <Plus className={className} strokeWidth={2.5} aria-hidden="true" />;
}

export function IconCopy({ className = 'h-4 w-4' }: IconProps) {
  return <Copy className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconHome({
  className = 'h-5 w-5',
  filled = false,
}: {
  className?: string;
  filled?: boolean;
}) {
  return <Home className={className} strokeWidth={filled ? 2.3 : 1.9} aria-hidden="true" />;
}

export function IconProfile({
  className = 'h-5 w-5',
  filled = false,
}: {
  className?: string;
  filled?: boolean;
}) {
  return <User className={className} strokeWidth={filled ? 2.3 : 1.9} aria-hidden="true" />;
}

export function IconEdit({ className = 'h-4 w-4' }: IconProps) {
  return <Pencil className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconBell({ className = 'h-5 w-5' }: IconProps) {
  return <Bell className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconCoupon({ className = 'h-5 w-5' }: IconProps) {
  return <TicketPercent className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconGamepadClock({ className = 'h-5 w-5' }: IconProps) {
  return <Gamepad2 className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconGamepadStats({ className = 'h-5 w-5' }: IconProps) {
  return <BarChart3 className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconGift({ className = 'h-5 w-5' }: IconProps) {
  return <Gift className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconTranslate({ className = 'h-5 w-5' }: IconProps) {
  return <Languages className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconSettings({ className = 'h-5 w-5' }: IconProps) {
  return <Settings className={className} strokeWidth={2} aria-hidden="true" />;
}

export function IconCrownGold({ className = 'h-8 w-8' }: IconProps) {
  return (
    <Crown
      className={`text-[#D97706] fill-[#FACC15] ${className}`}
      strokeWidth={1.8}
      aria-hidden="true"
    />
  );
}
