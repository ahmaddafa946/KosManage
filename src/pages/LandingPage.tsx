import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BedDouble,
  Building2,
  CheckCircle2,
  LayoutDashboard,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useTheme } from '@/features/theme/ThemeContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const FEATURES = [
  {
    title: 'Manajemen Kamar',
    description:
      'Kelola daftar kamar, lantai, fasilitas, harga sewa, serta status ketersediaan dan pemeliharaan secara terpusat.',
    icon: BedDouble,
  },
  {
    title: 'Manajemen Penghuni',
    description:
      'Simpan profil penghuni, periode sewa, penempatan kamar aktif, serta riwayat hunian dengan rapi dan tervalidasi.',
    icon: Users,
  },
  {
    title: 'Pencatatan Pembayaran',
    description:
      'Catat tagihan bulanan, pantau jatuh tempo, dan verifikasi pembayaran tunai maupun transfer secara transparan.',
    icon: Wallet,
  },
  {
    title: 'Laporan Keuangan',
    description:
      'Tinjau ringkasan pemasukan terkonfirmasi dan tagihan tertunda berdasarkan periode untuk evaluasi arus kas kos.',
    icon: BarChart3,
  },
  {
    title: 'Laporan Pemeliharaan',
    description:
      'Terima dan tindak lanjuti keluhan fasilitas dari penghuni lengkap dengan kategori prioritas dan progres perbaikan.',
    icon: Wrench,
  },
  {
    title: 'Dashboard Operasional',
    description:
      'Pantau tingkat hunian, status kamar, jadwal jatuh tempo terdekat, dan aktivitas operasional harian dalam satu layar.',
    icon: LayoutDashboard,
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Daftarkan akun Owner',
    description: 'Buat akun pemilik kos dengan cepat melalui autentikasi terenkripsi untuk mulai mengelola properti Anda.',
  },
  {
    step: '02',
    title: 'Atur data kos dan kamar',
    description: 'Lengkapi identitas properti, tambahkan daftar kamar beserta fasilitas dan tarif sewa bulanan.',
  },
  {
    step: '03',
    title: 'Tambahkan penghuni',
    description: 'Tempatkan penghuni ke kamar yang tersedia agar status hunian dan periode sewa tercatat otomatis.',
  },
  {
    step: '04',
    title: 'Kelola pembayaran dan pantau laporan',
    description: 'Catat pembayaran sewa setiap periode serta pantau laporan keuangan dan pemeliharaan secara berkala.',
  },
] as const;

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div id="beranda" className="relative min-h-screen overflow-x-hidden text-foreground">
      {/* Subtle ambient background accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-[-6%] top-[-4%] -z-10 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl dark:bg-cyan-500/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed right-[-5%] top-[18%] -z-10 h-96 w-96 rounded-full bg-primary/15 blur-3xl dark:bg-primary/10"
      />

      {/* Sticky Glassmorphism Navbar */}
      <header className="sticky top-0 z-50 px-3 pt-3 sm:px-6 sm:pt-4">
        <nav
          aria-label="Navigasi publik"
          className="glass-strong mx-auto flex max-w-6xl items-center justify-between rounded-2xl px-4 py-3 sm:px-6"
        >
          <a href="#beranda" className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-white/70 dark:ring-white/10">
              <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight">KosManage</span>
          </a>

          <div className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
            <a href="#beranda" className="transition-colors hover:text-foreground">
              Beranda
            </a>
            <a href="#fitur" className="transition-colors hover:text-foreground">
              Fitur
            </a>
            <a href="#tentang" className="transition-colors hover:text-foreground">
              Tentang
            </a>
          </div>

          <div className="hidden items-center gap-2.5 md:flex">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="rounded-xl"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button asChild variant="ghost" className="rounded-xl">
              <Link to="/login">Masuk</Link>
            </Button>
            <Button asChild className="rounded-xl">
              <Link to="/register">Daftar</Link>
            </Button>
          </div>

          <div className="flex items-center gap-1.5 md:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="rounded-xl"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              className="rounded-xl"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="glass-strong mx-auto mt-2 max-w-6xl space-y-3 rounded-2xl p-4 md:hidden">
            <div className="flex flex-col space-y-2 text-sm font-medium">
              <a
                href="#beranda"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-accent"
              >
                Beranda
              </a>
              <a
                href="#fitur"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-accent"
              >
                Fitur
              </a>
              <a
                href="#tentang"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-accent"
              >
                Tentang
              </a>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60">
              <Button asChild variant="outline" className="w-full rounded-xl">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                  Masuk
                </Link>
              </Button>
              <Button asChild className="w-full rounded-xl">
                <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                  Daftar
                </Link>
              </Button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:space-y-28">
        {/* Hero Section */}
        <section className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Platform Manajemen Operasional Kos</span>
            </div>

            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
              Kelola Kos Lebih Mudah, Semua dalam Satu Tempat.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              KosManage membantu pemilik kos mengelola kamar, penghuni, pembayaran, dan laporan operasional melalui satu aplikasi yang praktis dan terorganisir.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild size="lg" className="h-12 rounded-xl px-6 text-base">
                <Link to="/register">
                  Mulai Sekarang
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-12 rounded-xl px-6 text-base">
                <Link to="/login">Masuk</Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                Isolasi data per pemilik (RLS)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
                Siap di desktop, tablet, & seluler
              </span>
            </div>
          </div>

          {/* Architectural UI/CSS Dashboard Preview (Non-deceptive illustration) */}
          <div className="lg:col-span-6">
            <div
              aria-label="Pratinjau tata letak antarmuka KosManage"
              className="glass-strong relative overflow-hidden rounded-3xl p-4 sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" aria-hidden="true" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" aria-hidden="true" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" aria-hidden="true" />
                  <span className="ml-2 text-xs font-medium text-muted-foreground">
                    Pratinjau Tata Letak Antarmuka
                  </span>
                </div>
                <Badge variant="outline" className="text-[11px]">
                  Ilustrasi UI
                </Badge>
              </div>

              <div className="grid gap-3 sm:grid-cols-12">
                {/* Mini sidebar representation */}
                <div className="glass-surface hidden space-y-2 rounded-2xl p-3 sm:col-span-4 sm:block">
                  <div className="flex items-center gap-2 rounded-xl bg-primary/15 px-2.5 py-2 text-xs font-semibold text-primary">
                    <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Dashboard</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-muted-foreground">
                    <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Kamar</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-muted-foreground">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Penghuni</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-muted-foreground">
                    <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pembayaran</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-muted-foreground">
                    <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Laporan</span>
                  </div>
                </div>

                {/* Schematic content workspace */}
                <div className="space-y-3 sm:col-span-8">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="glass-surface rounded-2xl p-3">
                      <span className="text-[11px] font-medium text-muted-foreground">Status Kamar</span>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full w-3/4 rounded-full bg-primary/80" />
                      </div>
                      <div className="mt-2 flex gap-1">
                        <Badge variant="success" className="px-1.5 py-0 text-[10px]">Terisi</Badge>
                        <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">Kosong</Badge>
                      </div>
                    </div>

                    <div className="glass-surface rounded-2xl p-3">
                      <span className="text-[11px] font-medium text-muted-foreground">Tagihan Sewa</span>
                      <div className="mt-2 space-y-1.5">
                        <div className="h-2 w-4/5 rounded-full bg-emerald-500/60" />
                        <div className="h-2 w-1/2 rounded-full bg-amber-500/60" />
                      </div>
                      <span className="mt-2 inline-block text-[10px] text-muted-foreground">Pantau jatuh tempo</span>
                    </div>

                    <div className="glass-surface rounded-2xl p-3">
                      <span className="text-[11px] font-medium text-muted-foreground">Pemeliharaan</span>
                      <div className="mt-2 flex items-center gap-1.5">
                        <Wrench className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span className="text-[11px] font-medium">Terjadwal</span>
                      </div>
                      <div className="mt-2 h-2 w-2/3 rounded-full bg-primary/40" />
                    </div>
                  </div>

                  {/* Schematic table rows */}
                  <div className="glass-surface space-y-2.5 rounded-2xl p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Ringkasan Modul Operasional</span>
                      <span className="text-[11px] text-muted-foreground">Tersinkronisasi otomatis</span>
                    </div>
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between rounded-xl border border-border/50 bg-background/40 px-3 py-2 text-xs">
                        <span className="font-medium">Ketersediaan & Tarif Kamar</span>
                        <Badge variant="outline" className="text-[10px]">Real-time</Badge>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-border/50 bg-background/40 px-3 py-2 text-xs">
                        <span className="font-medium">Verifikasi Pembayaran & Riwayat</span>
                        <Badge variant="success" className="text-[10px]">Tercatat</Badge>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-border/50 bg-background/40 px-3 py-2 text-xs">
                        <span className="font-medium">Rekapitulasi Keuangan Bulanan</span>
                        <Badge variant="secondary" className="text-[10px]">Siap Ekspor</Badge>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Fitur Utama Section */}
        <section id="fitur" className="scroll-mt-24 space-y-10">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Fitur Utama</p>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Dirancang khusus untuk kebutuhan operasional kos harian
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Seluruh modul saling terhubung agar Anda tidak perlu lagi berpindah antara catatan manual dan lembar kerja terpisah.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="glass-surface glass-interactive flex flex-col justify-between rounded-2xl p-6"
                >
                  <div className="space-y-4">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-white/70 dark:ring-white/10">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-lg font-semibold tracking-tight">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Cara Kerja & Tentang Section */}
        <section id="tentang" className="scroll-mt-24 space-y-10">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Cara Kerja & Tentang</p>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Mulai kelola properti kos dalam empat langkah sederhana
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              KosManage mengutamakan keakuratan pencatatan, keamanan akses berbasis peran, dan kemudahan penggunaan bagi pemilik kos.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="glass-surface relative rounded-2xl p-6">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary/15 text-xs font-bold text-primary">
                  {item.step}
                </span>
                <h3 className="mt-4 text-base font-semibold tracking-tight">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA Banner */}
        <section aria-label="Ajakan bergabung">
          <div className="glass-strong rounded-3xl px-6 py-10 text-center sm:px-12 sm:py-14">
            <h2 className="mx-auto max-w-2xl text-2xl font-bold tracking-tight sm:text-3xl">
              Siap merapikan pengelolaan kamar, penghuni, dan pembayaran kos Anda?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Buat akun pemilik kos sekarang atau masuk ke akun Anda untuk melanjutkan pengelolaan operasional.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" className="h-12 rounded-xl px-7 text-base">
                <Link to="/register">
                  Mulai Sekarang
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-12 rounded-xl px-7 text-base">
                <Link to="/login">Masuk</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-background/40 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className="font-semibold text-foreground">KosManage</span>
            <span>· Sistem Manajemen Operasional Kos</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#beranda" className="hover:text-foreground">
              Beranda
            </a>
            <a href="#fitur" className="hover:text-foreground">
              Fitur
            </a>
            <a href="#tentang" className="hover:text-foreground">
              Tentang
            </a>
            <Link to="/login" className="hover:text-foreground">
              Masuk
            </Link>
            <Link to="/register" className="hover:text-foreground">
              Daftar
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
