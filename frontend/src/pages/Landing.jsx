import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  MessageSquare, Trophy,
  Check, X, ChevronDown, ChevronUp, Loader2, Mail, 
  ShieldCheck, Star, ArrowUpRight, Compass, Activity,
} from 'lucide-react';

// Custom inline SVG icons since brand icons are not in the installed lucide-react version
const Instagram = (props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

// Helper to determine API URL with fail-safe resolution
const getApiUrl = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5050/api';
  }
  return '/api';
};

const API_URL = getApiUrl();

// Fail-safe fetch helper that prevents HTML JSON parse crashes
const safeFetchJson = async (url, options = {}) => {
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      const data = await res.json();
      return { ok: res.ok, status: res.status, data };
    }
    return { 
      ok: false, 
      status: res.status, 
      data: { message: "Connection issue. Please check that backend server is running on port 5050." } 
    };
  } catch {
    return { 
      ok: false, 
      status: 500, 
      data: { message: "Network error. Could not reach backend server." } 
    };
  }
};

const COUNTRIES = [
  "United States", "India", "United Kingdom", "Canada", "Australia",
  "Germany", "France", "Japan", "South Korea", "Brazil", "Mexico",
  "Spain", "Italy", "Netherlands", "Sweden", "Norway", "Argentina",
  "Singapore", "United Arab Emirates", "New Zealand", "Ireland", "Other"
];



const Landing = () => {
  const [searchParams] = useSearchParams();
  const requestedPolicy = searchParams.get('policy');
  // Waitlist form states
  const [formData, setFormData] = useState({ name: '', email: '', country: '', favoriteMovie: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [userQueueNum, setUserQueueNum] = useState(null);
  const [memberPassId, setMemberPassId] = useState('');

  // OTP Verification states ('form' | 'otp' | 'success')
  const [otpStep, setOtpStep] = useState('form');
  const [otpCode, setOtpCode] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState('');

  // FAQ states
  const [openFaq, setOpenFaq] = useState(null);

  // Policy Modal state ('privacy' | 'terms' | null)
  const [activePolicyModal, setActivePolicyModal] = useState(() =>
    ['privacy', 'terms'].includes(requestedPolicy) ? requestedPolicy : null
  );

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // Step 1: Send OTP to user's email
  const handleSendOTP = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (!formData.name.trim() || !formData.email.trim()) {
      setError('Name and Email Address are required.');
      setLoading(false);
      return;
    }

    const { ok, data } = await safeFetchJson(`${API_URL}/waitlist/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    });

    if (!ok) {
      setError(data.message || 'Verification failed. Please try again.');
      setLoading(false);
      return;
    }

    setDemoOtpHint(data.demoOtp || '');
    setOtpStep('otp');
    setLoading(false);
  };

  // Step 2: Verify 6-digit OTP code
  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      setError('Please enter a valid 6-digit verification code.');
      setLoading(false);
      return;
    }

    const { ok, data } = await safeFetchJson(`${API_URL}/waitlist/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: formData.email,
        otp: otpCode.trim()
      })
    });

    if (!ok) {
      setError(data.message || 'Verification code failed.');
      setLoading(false);
      return;
    }

    if (data.data?.passId) {
      setMemberPassId(data.data.passId);
    }
    setUserQueueNum(data.data.queueNum);
    setOtpStep('success');
    setLoading(false);
  };

  const toggleFaq = (index) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  // Smooth scroll handler
  const scrollToSection = (id) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };



  return (
    <div className="min-h-screen bg-[#090909] text-white overflow-x-hidden font-sans relative">
      
      {/* BACKGROUND EFFECTS */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-[40%] -left-[20%] w-[80%] h-[80%] rounded-full bg-radial from-[#F5BF26]/10 to-transparent blur-[120px]" />
        <div className="absolute top-[20%] -right-[30%] w-[80%] h-[80%] rounded-full bg-radial from-[#F5BF26]/8 to-transparent blur-[120px]" />
        <div className="absolute top-[60%] -left-[30%] w-[85%] h-[85%] rounded-full bg-radial from-[#F5BF26]/5 to-transparent blur-[150px]" />
      </div>

      {/* A. FLOATING NAVIGATION */}
      <nav className="fixed top-4 left-1/2 -translate-x-1/2 w-[90%] max-w-5xl z-50 transition-all duration-300">
        <div className="backdrop-blur-xl bg-[#111111]/70 border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.5)] rounded-full px-6 py-3 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <img src="/images/logo_text.png" alt="CINELITH" className="h-14 md:h-16 w-auto object-contain" />
          </div>

          {/* Links */}
          <div className="hidden md:flex items-center gap-8 text-sm font-medium text-[#B5B5B5]">
            <button onClick={() => scrollToSection('about')} className="hover:text-white transition-colors cursor-pointer">About</button>
            <button onClick={() => scrollToSection('roadmap')} className="hover:text-white transition-colors cursor-pointer">Roadmap</button>
            <button onClick={() => scrollToSection('community')} className="hover:text-white transition-colors cursor-pointer">Community</button>
            <button onClick={() => scrollToSection('faq')} className="hover:text-white transition-colors cursor-pointer">FAQ</button>
          </div>

          {/* CTA */}
          <div>
            <button 
              onClick={() => scrollToSection('signup')}
              className="bg-gradient-to-r from-[#F5BF26] to-[#F5BF26] hover:from-[#F5C400] hover:to-[#E2B220] text-black font-semibold text-xs md:text-sm px-5 py-2.5 rounded-full transition-all duration-300 transform hover:scale-105 shadow-[0_0_20px_rgba(245,191,38,0.3)] hover:shadow-[0_0_25px_rgba(245,191,38,0.5)] cursor-pointer"
            >
              Join Early Access
            </button>
          </div>
        </div>
      </nav>

      {/* B. HERO SECTION */}
            <section className="min-h-screen flex flex-col justify-center items-center pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto relative z-10 text-center">
        
        {/* Hero Content */}
        <div className="flex flex-col items-center justify-center space-y-8 max-w-4xl mx-auto">
          
          {/* Headline */}
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="text-5xl md:text-7xl font-black tracking-tight leading-[1.05] text-white"
          >
            Discover. Discuss. <br />
            <span className="text-[#F5BF26] filter drop-shadow-[0_0_30px_rgba(245,191,38,0.15)]">
              Connect Through Cinema.
            </span>
          </motion.h1>

          {/* Supporting Text */}
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="text-[#B5B5B5] text-base md:text-xl max-w-2xl font-normal leading-relaxed"
          >
            A premium space for film enthusiasts. No clutter, no noise. Just beautiful curation and meaningful conversation.
          </motion.p>

          {/* CTA Button */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="pt-2"
          >
            <button 
              onClick={() => scrollToSection('signup')}
              className="bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-bold px-10 py-4 rounded-full transition-all duration-300 shadow-[0_0_40px_rgba(245,191,38,0.35)] hover:shadow-[0_0_50px_rgba(245,191,38,0.55)] transform hover:scale-105 cursor-pointer text-sm md:text-base tracking-wide"
            >
              Secure Your Spot
            </button>
          </motion.div>
        </div>

      </section>

      {/* C. PROBLEM STATEMENT */}
      <section id="problem" className="py-24 bg-[#111111] border-y border-white/[0.04] relative z-10 px-4 md:px-8">
        <div className="max-w-4xl mx-auto text-center space-y-12">
          
          <div className="space-y-4">
            <h2 className="text-xs uppercase tracking-widest text-[#F5BF26] font-bold">The Problem</h2>
            <h3 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              Movie Discovery Shouldn't Be This Complicated
            </h3>
          </div>

          {/* Visual Flow diagram */}
          <div className="bg-[#090909] border border-white/[0.06] rounded-3xl p-8 shadow-inner">
            <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-2">
              
              <div className="bg-[#1A1A1A] px-4 py-3 rounded-xl border border-white/[0.05] text-xs font-semibold min-w-[120px] hover:border-red-500/30 transition-all">
                🔍 Google
              </div>
              <span className="text-[#B5B5B5] md:rotate-0 rotate-90">➔</span>
              
              <div className="bg-[#1A1A1A] px-4 py-3 rounded-xl border border-white/[0.05] text-xs font-semibold min-w-[120px] hover:border-red-500/30 transition-all">
                📊 IMDb
              </div>
              <span className="text-[#B5B5B5] md:rotate-0 rotate-90">➔</span>
              
              <div className="bg-[#1A1A1A] px-4 py-3 rounded-xl border border-white/[0.05] text-xs font-semibold min-w-[120px] hover:border-red-500/30 transition-all">
                💚 Letterboxd
              </div>
              <span className="text-[#B5B5B5] md:rotate-0 rotate-90">➔</span>
              
              <div className="bg-[#1A1A1A] px-4 py-3 rounded-xl border border-white/[0.05] text-xs font-semibold min-w-[120px] hover:border-red-500/30 transition-all">
                📺 OTT Apps
              </div>
              <span className="text-[#B5B5B5] md:rotate-0 rotate-90">➔</span>
              
              <div className="bg-[#1A1A1A] px-4 py-3 rounded-xl border border-white/[0.05] text-xs font-semibold min-w-[120px] hover:border-red-500/30 transition-all">
                🎥 YouTube
              </div>
              <span className="text-[#B5B5B5] md:rotate-0 rotate-90">➔</span>
              
              <div className="bg-[#1A1A1A] px-4 py-3 rounded-xl border border-white/[0.05] text-xs font-semibold min-w-[120px] hover:border-red-500/30 transition-all">
                🤖 Reddit
              </div>

            </div>

            <div className="mt-8 border-t border-white/[0.06] pt-6 flex flex-col items-center">
              <div className="text-red-500/90 text-sm font-semibold uppercase tracking-wider mb-2">
                The Frustrating Result:
              </div>
              <div className="text-2xl md:text-3xl font-black text-white">
                Information Everywhere. <span className="text-red-500">Decision Nowhere.</span>
              </div>
            </div>
          </div>

          <p className="text-[#B5B5B5] text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            Today, discovering what to watch requires jumping between multiple platforms, comparing ratings, searching reviews, and reading endless opinions. The experience is fragmented, time-consuming, and lacks personalization.
          </p>

          <div className="pt-4">
            <div className="inline-block bg-[#F5BF26]/10 border border-[#F5BF26]/20 px-6 py-3 rounded-2xl text-[#F5BF26] font-bold text-sm md:text-base">
              ✨ CINELITH brings everything together in one seamless experience.
            </div>
          </div>

        </div>
      </section>

      {/* D. ABOUT CINELITH / FEATURES */}
      <section id="about" className="py-24 px-4 md:px-8 max-w-7xl mx-auto relative z-10">
        <div className="text-center mb-16 max-w-4xl mx-auto">
          <h3 className="text-3xl md:text-5xl font-black text-gray-200 tracking-tight">
            A unified cinematic experience.
          </h3>
        </div>

        {/* 4 Feature Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Card 1: Movie Discovery */}
          <div className="md:col-span-8 bg-[#141414] border border-white/[0.08] hover:border-[#F5BF26]/40 transition-all duration-300 rounded-3xl p-8 min-h-[300px] flex flex-col md:flex-row justify-between relative overflow-hidden group">
            
            {/* Left Content Column */}
            <div className="w-full md:w-[48%] flex flex-col justify-between relative z-20 h-full min-h-[180px] md:min-h-0">
              <div className="w-10 h-10 rounded-full bg-[#F5BF26]/10 border border-[#F5BF26]/30 text-[#F5BF26] flex items-center justify-center mb-6">
                <Compass className="w-5 h-5" />
              </div>
              
              <div>
                <h4 className="text-2xl font-extrabold text-white mb-2 tracking-tight">Movie Discovery</h4>
                <p className="text-sm text-[#B5B5B5] leading-relaxed font-medium">
                  Find hidden gems curated by a community that shares your specific cinematic language.
                </p>
              </div>
            </div>

            {/* Right Cinematic Background Column with C Logo */}
            <div className="w-full md:w-[52%] h-[220px] md:h-full md:absolute md:right-0 md:top-0 z-10 border-t md:border-t-0 md:border-l border-white/[0.06] relative overflow-hidden group/bg mt-6 md:mt-0 flex items-center justify-center bg-[#0d0d0d]">
              <img 
                src="/images/logo_mark.png" 
                alt="CINELITH C Logo" 
                className="w-32 h-32 md:w-40 md:h-40 object-contain opacity-40 group-hover/bg:scale-110 transition-transform duration-700 filter drop-shadow-[0_0_25px_rgba(245,191,38,0.3)]" 
              />
              <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-[#141414] via-transparent to-transparent pointer-events-none" />
            </div>

          </div>

          {/* Card 2: Personal Dashboard */}
          <div className="md:col-span-4 bg-[#141414] border border-white/[0.08] hover:border-[#F5BF26]/40 transition-all duration-300 rounded-3xl p-8 min-h-[300px] flex flex-col justify-between group">
            <div className="w-10 h-10 rounded-xl bg-[#F5BF26]/10 border border-[#F5BF26]/30 text-[#F5BF26] flex items-center justify-center mb-6">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-2xl font-extrabold text-white mb-2 tracking-tight">Personal Dashboard</h4>
              <p className="text-sm text-[#B5B5B5] leading-relaxed font-medium">
                Your entire film history, elegantly visualized.
              </p>
            </div>
          </div>

          {/* Card 3: Taste Analytics */}
          <div className="md:col-span-4 bg-[#141414] border border-white/[0.08] hover:border-[#F5BF26]/40 transition-all duration-300 rounded-3xl p-8 min-h-[300px] flex flex-col justify-between group">
            <div className="w-10 h-10 rounded-xl bg-[#F5BF26]/10 border border-[#F5BF26]/30 text-[#F5BF26] flex items-center justify-center mb-6">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-2xl font-extrabold text-white mb-2 tracking-tight">Taste Profile</h4>
              <p className="text-sm text-[#B5B5B5] leading-relaxed font-medium">
                Build a profile from the titles, ratings, and preferences you choose to save.
              </p>
            </div>
          </div>

          {/* Card 4: Community & Discussions */}
          <div className="md:col-span-8 bg-[#141414] border border-white/[0.08] hover:border-[#F5BF26]/40 transition-all duration-300 rounded-3xl p-8 min-h-[300px] flex flex-col justify-between group">
            <div className="w-10 h-10 rounded-xl bg-[#F5BF26]/10 border border-[#F5BF26]/30 text-[#F5BF26] flex items-center justify-center mb-6">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-2xl font-extrabold text-white mb-2 tracking-tight">Community & Discussions</h4>
              <p className="text-sm text-[#B5B5B5] leading-relaxed max-w-xl font-medium">
                Engage in nuanced conversations. Form clubs based on directors, genres, or eras.
              </p>
            </div>
          </div>

        </div>
      </section>

      {/* F. CORE EXPERIENCE */}
      <section className="py-24 px-4 md:px-8 max-w-7xl mx-auto relative z-10">
        <div className="text-center space-y-4 mb-16">
          <h2 className="text-xs uppercase tracking-widest text-[#F5BF26] font-bold">The Journey</h2>
          <h3 className="text-3xl md:text-5xl font-extrabold tracking-tight">
            How CINELITH Works
          </h3>
          <p className="text-[#B5B5B5] max-w-xl mx-auto text-sm md:text-base">
            Instead of giving you a massive list of features, this is the path you take on day one.
          </p>
        </div>

        {/* Timeline Path */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 relative">
          
          {[
            { step: '1', title: 'Discover', desc: 'Find movies and series tailored to your exact taste, mood, or group recommendation preferences.' },
            { step: '2', title: 'Track', desc: 'Build lists, record watches in your diary, and keep tab of rating distributions.' },
            { step: '3', title: 'Discuss', desc: 'Join discussion hubs, write detailed reviews, and debate plot holes with the community.' },
            { step: '4', title: 'Connect', desc: 'Follow friends and top critics who share matching tastes and cinematic sensibilities.' },
            { step: '5', title: 'Build Identity', desc: 'Earn your cinematic level, collect badges, and display your personalized taste analytic dashboard.' }
          ].map((item, idx) => (
            <div key={idx} className="bg-[#1A1A1A] border border-white/[0.06] rounded-2xl p-6 relative group hover:border-[#F5BF26]/20 transition-all duration-300">
              <span className="absolute -top-4 -left-4 w-9 h-9 rounded-xl bg-gradient-to-tr from-[#F5BF26] to-[#F5BF26] flex items-center justify-center text-black font-extrabold text-sm shadow-md">
                {item.step}
              </span>
              <h4 className="text-lg font-bold mt-2 mb-3 text-white group-hover:text-[#F5BF26] transition-colors">{item.title}</h4>
              <p className="text-xs text-[#B5B5B5] leading-relaxed">{item.desc}</p>
            </div>
          ))}

        </div>
      </section>

      {/* G. WHY CINELITH? (Comparison Table) */}
      <section className="py-24 bg-[#111111] border-y border-white/[0.04] relative z-10 px-4 md:px-8">
        <div className="max-w-6xl mx-auto space-y-12">
          
          <div className="text-center space-y-4">
            <h2 className="text-xs uppercase tracking-widest text-[#F5BF26] font-bold">Comparison</h2>
            <h3 className="text-3xl md:text-5xl font-extrabold tracking-tight">
              Why CINELITH?
            </h3>
            <p className="text-[#B5B5B5] max-w-xl mx-auto text-sm md:text-base">
              See how CINELITH sets the standard for the next-generation cinema experience.
            </p>
          </div>

          {/* Comparison Table */}
          <div className="overflow-x-auto rounded-3xl border border-white/[0.08] bg-[#090909]">
            <table className="w-full border-collapse text-left min-w-[700px]">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.02]">
                  <th className="p-5 text-sm font-bold uppercase tracking-wider text-[#B5B5B5]">Experience Feature</th>
                  <th className="p-5 text-sm font-bold uppercase tracking-wider text-[#B5B5B5] text-center">IMDb</th>
                  <th className="p-5 text-sm font-bold uppercase tracking-wider text-[#B5B5B5] text-center">Letterboxd</th>
                  <th className="p-5 text-sm font-bold uppercase tracking-wider text-[#B5B5B5] text-center">OTT Apps</th>
                  <th className="p-5 text-sm font-bold uppercase tracking-wider text-white text-center bg-[#F5BF26]/5 border-x border-[#F5BF26]/10">CINELITH</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { feature: 'Complete Movie Database', imdb: 'check', lb: 'check', ott: 'cross', cl: 'check' },
                  { feature: 'Personalized Dashboard', imdb: 'cross', lb: 'limited', ott: 'cross', cl: 'check' },
                  { feature: 'Community Discussions', imdb: 'cross', lb: 'limited', ott: 'cross', cl: 'check' },
                  { feature: 'Taste Analytics', imdb: 'cross', lb: 'cross', ott: 'cross', cl: 'check' },
                  { feature: 'AI Recommendations', imdb: 'cross', lb: 'cross', ott: 'limited', cl: 'check' },
                  { feature: 'Social Network Features', imdb: 'cross', lb: 'partial', ott: 'cross', cl: 'check' }
                ].map((row, idx) => (
                  <tr key={idx} className="border-b border-white/[0.05] hover:bg-white/[0.01] transition-colors">
                    <td className="p-5 text-sm font-semibold text-white">{row.feature}</td>
                    
                    {/* IMDb */}
                    <td className="p-5 text-center">
                      {row.imdb === 'check' && <Check className="w-5 h-5 text-green-500 mx-auto" />}
                      {row.imdb === 'cross' && <X className="w-5 h-5 text-red-500/50 mx-auto" />}
                    </td>

                    {/* Letterboxd */}
                    <td className="p-5 text-center text-[#B5B5B5] text-xs">
                      {row.lb === 'check' && <Check className="w-5 h-5 text-green-500 mx-auto" />}
                      {row.lb === 'limited' && <span className="bg-neutral-800 text-[10px] px-2 py-0.5 rounded font-semibold text-neutral-400">Limited</span>}
                      {row.lb === 'partial' && <span className="bg-neutral-800 text-[10px] px-2 py-0.5 rounded font-semibold text-neutral-400">Partial</span>}
                      {row.lb === 'cross' && <X className="w-5 h-5 text-red-500/50 mx-auto" />}
                    </td>

                    {/* OTT Apps */}
                    <td className="p-5 text-center text-[#B5B5B5] text-xs">
                      {row.ott === 'check' && <Check className="w-5 h-5 text-green-500 mx-auto" />}
                      {row.ott === 'limited' && <span className="bg-neutral-800 text-[10px] px-2 py-0.5 rounded font-semibold text-neutral-400">Limited</span>}
                      {row.ott === 'cross' && <X className="w-5 h-5 text-red-500/50 mx-auto" />}
                    </td>

                    {/* CINELITH */}
                    <td className="p-5 text-center bg-[#F5BF26]/5 border-x border-[#F5BF26]/10 font-bold text-[#F5BF26]">
                      <Check className="w-6 h-6 text-[#F5BF26] mx-auto filter drop-shadow-[0_0_8px_rgba(245,191,38,0.5)]" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </div>
      </section>

      {/* H. PRODUCT ROADMAP */}
      <section id="roadmap" className="py-24 px-4 md:px-8 max-w-7xl mx-auto relative z-10">
        <div className="text-center space-y-4 mb-16">
          <h2 className="text-xs uppercase tracking-widest text-[#F5BF26] font-bold">Vision</h2>
          <h3 className="text-3xl md:text-5xl font-extrabold tracking-tight">
            Product Roadmap
          </h3>
          <p className="text-[#B5B5B5] max-w-xl mx-auto text-sm md:text-base">
            Our long-term master plan to redefine cinematic experiences.
          </p>
        </div>

        {/* Roadmap horizontal timeline */}
        <div className="relative">
          {/* Main Connector Line */}
          <div className="absolute top-1/2 left-0 w-full h-0.5 bg-gradient-to-r from-[#F5BF26]/10 via-[#F5BF26] to-[#F5BF26]/10 hidden lg:block -translate-y-1/2" />
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              { phase: 'Phase 1', title: 'Movie Discovery', desc: 'Complete catalog search, filter lists, rating index integration, and custom collections creation.' },
              { phase: 'Phase 2', title: 'Community & Social', desc: 'Direct message channels, user follows, group discussion threads, and film quizzes.' },
              { phase: 'Phase 3', title: 'OTT Platform', desc: 'Seamless integration with media streams, letting you play and rent movies directly on-platform.' },
              { phase: 'Phase 4', title: 'Cinema Experiences', desc: 'Booking cinema slots, local cinephile meetups, and real-life film group check-ins.' }
            ].map((step, idx) => (
              <div key={idx} className="bg-[#1A1A1A] border border-white/[0.06] rounded-2xl p-6 relative flex flex-col items-center text-center space-y-3 group hover:border-[#F5BF26]/40 transition-all duration-300">
                <span className="text-[11px] uppercase tracking-wider text-[#F5BF26] font-bold">{step.phase}</span>
                <div className="w-3 h-3 rounded-full bg-[#F5BF26] group-hover:scale-150 transition-transform duration-300 shadow-[0_0_10px_rgba(245,191,38,0.5)]" />
                <h4 className="font-extrabold text-base text-white">{step.title}</h4>
                <p className="text-xs text-[#B5B5B5] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* I. EARLY ACCESS REGISTRATION (Waitlist Form matching screenshot) */}
      <section id="signup" className="py-24 bg-[#090909] relative z-10 px-4 md:px-8">
        <div className="max-w-xl mx-auto">
          
          {/* Main Card matching screenshot */}
          <div 
            className="border border-white/[0.08] rounded-3xl p-8 md:p-12 shadow-[0_20px_50px_rgba(0,0,0,0.9)] relative overflow-hidden text-center bg-[#0e0e0e]"
            style={{ background: 'radial-gradient(circle at top, rgba(245,191,38, 0.08) 0%, transparent 70%), #0d0d0d' }}
          >
            <AnimatePresence mode="wait">
              {otpStep === 'form' && (
                <motion.div
                  key="form-container"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="space-y-3">
                    <h3 className="text-3xl md:text-4xl font-black text-white tracking-tight leading-tight">
                      Become one of CINELITH’s first members.
                    </h3>
                    <p className="text-sm md:text-base text-gray-400 font-medium max-w-md mx-auto leading-relaxed">
                      Secure your username and receive founding member benefits.
                    </p>
                  </div>

                  <form onSubmit={handleSendOTP} className="space-y-3.5 max-w-md mx-auto pt-2">
                    {error && (
                      <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-xl text-xs font-semibold">
                        ⚠️ {error}
                      </div>
                    )}
                    
                    {/* Vertical stacked input fields */}
                    <div className="space-y-3 text-left">
                      <div>
                        <input 
                          type="text" 
                          name="name"
                          value={formData.name}
                          onChange={handleInputChange}
                          placeholder="Name *" 
                          disabled={loading}
                          required
                          className="w-full bg-[#151515] border border-white/10 focus:border-[#F5BF26] rounded-xl px-4 py-3.5 text-sm focus:outline-none text-white transition-all disabled:opacity-50 placeholder:text-gray-500"
                        />
                      </div>

                      <div>
                        <input 
                          type="email" 
                          name="email"
                          value={formData.email}
                          onChange={handleInputChange}
                          placeholder="Email Address *" 
                          disabled={loading}
                          required
                          className="w-full bg-[#151515] border border-white/10 focus:border-[#F5BF26] rounded-xl px-4 py-3.5 text-sm focus:outline-none text-white transition-all disabled:opacity-50 placeholder:text-gray-500"
                        />
                      </div>

                      <div className="relative">
                        <select 
                          name="country"
                          value={formData.country}
                          onChange={handleInputChange}
                          disabled={loading}
                          className="w-full bg-[#151515] border border-white/10 focus:border-[#F5BF26] rounded-xl px-4 py-3.5 text-sm focus:outline-none text-white transition-all disabled:opacity-50 appearance-none cursor-pointer pr-10"
                        >
                          <option value="" disabled className="bg-[#151515] text-gray-500">Select Your Country</option>
                          {COUNTRIES.map((c) => (
                            <option key={c} value={c} className="bg-[#151515] text-white py-1">
                              {c}
                            </option>
                          ))}
                        </select>
                        <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>

                      <div>
                        <input 
                          type="text" 
                          name="favoriteMovie"
                          value={formData.favoriteMovie}
                          onChange={handleInputChange}
                          placeholder="Your Favorite Movie" 
                          disabled={loading}
                          className="w-full bg-[#151515] border border-white/10 focus:border-[#F5BF26] rounded-xl px-4 py-3.5 text-sm focus:outline-none text-white transition-all disabled:opacity-50 placeholder:text-gray-500"
                        />
                      </div>
                    </div>

                    <div className="pt-3">
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-extrabold text-sm py-4 rounded-xl transition-all duration-300 shadow-[0_0_25px_rgba(245,191,38,0.3)] hover:shadow-[0_0_35px_rgba(245,191,38,0.5)] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Checking Email & Sending Code...
                          </>
                        ) : (
                          "Send Email Verification Code →"
                        )}
                      </button>
                    </div>
                  </form>

                </motion.div>
              )}

              {otpStep === 'otp' && (
                <motion.div
                  key="otp-container"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6 max-w-md mx-auto"
                >
                  <div className="space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-[#F5BF26]/10 text-[#F5BF26] flex items-center justify-center mx-auto mb-2 border border-[#F5BF26]/20">
                      <Mail className="w-6 h-6" />
                    </div>
                    <h3 className="text-2xl md:text-3xl font-black text-white tracking-tight">
                      Enter Verification Code
                    </h3>
                    <p className="text-xs md:text-sm text-gray-400 font-medium leading-relaxed">
                      We sent a 6-digit code to <b className="text-white">{formData.email}</b>
                    </p>
                  </div>

                  {demoOtpHint && (
                    <div className="bg-[#F5BF26]/10 border border-[#F5BF26]/30 text-[#F5BF26] p-3 rounded-xl text-xs font-mono font-bold text-center">
                      🔑 Demo Verification Code: <u className="tracking-widest">{demoOtpHint}</u>
                    </div>
                  )}

                  {error && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-xl text-xs font-semibold">
                      ⚠️ {error}
                    </div>
                  )}

                  <form onSubmit={handleVerifyOTP} className="space-y-4">
                    <div>
                      <input
                        type="text"
                        maxLength="6"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••••"
                        autoFocus
                        disabled={loading}
                        className="w-full bg-[#151515] border-2 border-[#F5BF26]/40 focus:border-[#F5BF26] rounded-xl py-4 text-center text-3xl font-mono tracking-[0.5em] font-black text-[#F5BF26] focus:outline-none transition-all disabled:opacity-50 placeholder:text-gray-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otpCode.length !== 6}
                      className="w-full bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-extrabold text-sm py-4 rounded-xl transition-all duration-300 shadow-[0_0_25px_rgba(245,191,38,0.3)] hover:shadow-[0_0_35px_rgba(245,191,38,0.5)] disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Verifying Code...
                        </>
                      ) : (
                        "Verify & Secure My Spot"
                      )}
                    </button>

                    <div className="flex items-center justify-between text-xs text-gray-400 pt-2">
                      <button
                        type="button"
                        onClick={() => { setOtpStep('form'); setError(''); }}
                        className="hover:text-white transition-colors cursor-pointer"
                      >
                        ← Edit Email
                      </button>
                      <button
                        type="button"
                        onClick={handleSendOTP}
                        className="text-[#F5BF26] hover:underline font-semibold cursor-pointer"
                      >
                        Resend Code
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {otpStep === 'success' && (
                <motion.div
                  key="success-container"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="text-center space-y-6 py-4"
                >
                  {/* Interactive Pre-Launch Founding Member Pass Card */}
                  <div className="bg-gradient-to-br from-[#181524] via-[#110f1c] to-[#0a0812] border-2 border-[#F5BF26]/40 p-6 md:p-8 rounded-3xl max-w-md mx-auto shadow-[0_0_50px_rgba(245,191,38,0.2)] text-left relative overflow-hidden">
                    {/* Glowing Pass Ribbon */}
                    <div className="absolute top-0 right-0 bg-[#F5BF26] text-black text-[10px] font-black uppercase tracking-widest px-4 py-1 rounded-bl-2xl shadow-md">
                      Verified Founding Pass
                    </div>

                    <div className="flex items-center gap-3 mb-6">
                      <img src="/images/logo_mark.png" alt="CINELITH" className="w-12 h-12 object-contain" />
                      <div>
                        <h4 className="text-lg font-black text-white leading-none">CINELITH</h4>
                        <span className="text-[10px] text-gray-400 font-semibold">Verified Founding Member</span>
                      </div>
                    </div>

                    <div className="space-y-3 border-y border-white/10 py-4 mb-4">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-gray-400">Member Name:</span>
                        <span className="font-extrabold text-white">{formData.name}</span>
                      </div>

                      <div className="flex justify-between items-center text-xs">
                        <span className="text-gray-400">Email:</span>
                        <span className="font-bold text-gray-200">{formData.email}</span>
                      </div>

                      {formData.country && <div className="flex justify-between items-center text-xs"><span className="text-gray-400">Country:</span><span className="font-bold text-gray-200">{formData.country}</span></div>}
                      {formData.favoriteMovie && <div className="flex justify-between items-center text-xs"><span className="text-gray-400">Favorite Film:</span><span className="font-bold text-[#F5BF26]">{formData.favoriteMovie}</span></div>}
                      {memberPassId && <div className="flex justify-between items-center text-xs pt-1"><span className="text-gray-400">Founding ID:</span><code className="bg-[#F5BF26]/10 text-[#F5BF26] px-2 py-0.5 rounded font-mono font-bold text-xs border border-[#F5BF26]/20">{memberPassId}</code></div>}
                    </div>

                    {userQueueNum != null && <div className="flex items-center justify-center pt-2"><div className="text-center"><span className="text-[9px] text-gray-400 uppercase tracking-wider block">Queue Position</span><span className="text-3xl font-black text-[#F5BF26]">#{userQueueNum}</span></div></div>}
                  </div>

                  <p className="text-xs text-gray-400 max-w-sm mx-auto">
                    🎉 Email verified! Your Founding Pass is activated & reserved.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

        </div>
      </section>

      {/* J. COMMUNITY SECTION */}
      <section id="community" className="py-24 px-4 md:px-8 max-w-7xl mx-auto relative z-10">
        <div className="text-center space-y-4 mb-16">
          <h2 className="text-xs uppercase tracking-widest text-[#F5BF26] font-bold">Community</h2>
          <h3 className="text-3xl md:text-5xl font-extrabold tracking-tight">
            Built for People Who Love Cinema
          </h3>
          <p className="text-[#B5B5B5] max-w-2xl mx-auto text-sm md:text-base">
            CINELITH is more than a platform—it's a growing community of people who believe movies deserve meaningful conversations, deeper discovery, and shared experiences.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          
          {/* Card 1: Instagram */}
          <div className="bg-[#1A1A1A] border border-white/[0.06] rounded-2xl p-6 flex flex-col justify-between group hover:border-[#F5BF26]/20 transition-all duration-300">
            <div>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-pink-500/10 to-purple-500/10 text-pink-400 flex items-center justify-center mb-4">
                <Instagram className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base mb-1">Instagram</h4>
              <p className="text-xs text-[#B5B5B5]">Daily cinematography highlights, movie trivia, and community features.</p>
            </div>
            <a href="https://www.instagram.com/cinelithofficial" target="_blank" rel="noopener noreferrer" className="text-xs text-[#F5BF26] hover:underline font-semibold mt-6 flex items-center gap-1.5 cursor-pointer">
              Follow @cinelithofficial <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>

          {/* Card 2: Official Contact */}
          <div className="bg-[#1A1A1A] border border-white/[0.06] rounded-2xl p-6 flex flex-col justify-between group hover:border-[#F5BF26]/20 transition-all duration-300">
            <div>
              <div className="w-10 h-10 rounded-xl bg-yellow-500/10 text-[#F5BF26] flex items-center justify-center mb-4">
                <Mail className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base mb-1">Official Support</h4>
              <p className="text-xs text-[#B5B5B5]">Inquiries, founding member support, and partnership requests.</p>
            </div>
            <a href="mailto:team@cinelith.com" className="text-xs text-[#F5BF26] hover:underline font-semibold mt-6 flex items-center gap-1.5 cursor-pointer">
              Email team@cinelith.com <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>

          {/* Card 3: Community Updates */}
          <div className="bg-[#1A1A1A] border border-white/[0.06] rounded-2xl p-6 flex flex-col justify-between group hover:border-[#F5BF26]/20 transition-all duration-300">
            <div>
              <div className="w-10 h-10 rounded-xl bg-[#F5BF26]/10 text-[#F5BF26] flex items-center justify-center mb-4">
                <Star className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base mb-1">Community Updates</h4>
              <p className="text-xs text-[#B5B5B5]">Read about our upcoming meetups and platform guidelines drafts.</p>
            </div>
            <button onClick={() => scrollToSection('signup')} className="text-left text-xs text-[#F5BF26] hover:underline font-semibold mt-6 flex items-center gap-1.5 cursor-pointer">
              Get Notified <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {/* Card 4: Development Progress */}
          <div className="bg-[#1A1A1A] border border-white/[0.06] rounded-2xl p-6 flex flex-col justify-between group hover:border-[#F5BF26]/20 transition-all duration-300">
            <div>
              <div className="w-10 h-10 rounded-xl bg-green-500/10 text-green-400 flex items-center justify-center mb-4">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-base mb-1">Development Progress</h4>
              <p className="text-xs text-[#B5B5B5]">Code is 84% complete. We are refining recommendation engine lints.</p>
            </div>
            <span className="text-xs text-[#B5B5B5] font-semibold mt-6 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-ping mr-1" /> Active Sprint
            </span>
          </div>

        </div>
      </section>

      {/* K. FREQUENTLY ASKED QUESTIONS */}
      <section id="faq" className="py-24 bg-[#111111] border-y border-white/[0.04] relative z-10 px-4 md:px-8">
        <div className="max-w-3xl mx-auto space-y-12">
          
          <div className="text-center space-y-4">
            <h2 className="text-xs uppercase tracking-widest text-[#F5BF26] font-bold">Answers</h2>
            <h3 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              Frequently Asked Questions
            </h3>
          </div>

          {/* Accordion List */}
          <div className="space-y-4">
            {[
              { q: 'What is CINELITH?', a: 'CINELITH is a dedicated social platform for film and television lovers. It combines a complete entertainment catalog with rich dashboard diaries, taste analysis charts, community debate forums, quizzes, and mood-based AI recommendations.' },
              { q: 'When will the product launch?', a: 'The closed beta opens to early access waitlisted members in waves starting Fall 2026. The general public release is planned for Winter 2026.' },
              { q: 'Is it free?', a: 'Yes! CINELITH is completely free to join. Premium badges, catalog searches, discussions, and standard recommendations require no credit card or payments.' },
              { q: 'How can I become a beta tester?', a: 'By entering your details in the Early Access waitlist section above. We select beta testers based on registration timestamp order.' },
              { q: 'Will there be a mobile app?', a: 'Absolutely. A fully responsive mobile web view is ready, and dedicated iOS and Android application binaries will be available alongside the launch of Phase 2.' },
              { q: 'What makes CINELITH different?', a: 'Unlike basic movie rating tools that focus purely on rating numbers, CINELITH constructs your "Cinematic Identity" based on genre, director preferences, and era breakdowns, while keeping community conversations central to the experience.' }
            ].map((faq, idx) => (
              <div 
                key={idx} 
                className="bg-[#090909] border border-white/[0.06] rounded-2xl overflow-hidden transition-all duration-300"
              >
                <button
                  onClick={() => toggleFaq(idx)}
                  className="w-full text-left p-5 flex items-center justify-between font-bold text-sm md:text-base text-white hover:text-[#F5BF26] transition-colors cursor-pointer select-none"
                >
                  <span>{faq.q}</span>
                  {openFaq === idx ? (
                    <ChevronUp className="w-5 h-5 text-[#F5BF26] flex-shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-[#B5B5B5] flex-shrink-0" />
                  )}
                </button>
                
                {openFaq === idx && (
                  <div className="p-5 pt-0 border-t border-white/[0.04] text-xs md:text-sm text-[#B5B5B5] leading-relaxed bg-white/[0.01]">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* L. FOOTER */}
      <footer className="bg-[#090909] border-t border-white/[0.05] relative z-10 px-4 md:px-8 py-12">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          
          {/* Brand/Copyright */}
          <div className="flex items-center gap-2">
            <img src="/images/logo_mark.png" alt="CINELITH Logo" className="w-10 h-10 object-contain" />
            <span className="text-xs text-[#B5B5B5]">
              © {new Date().getFullYear()} CINELITH. Discover, Discuss, Connect.
            </span>
          </div>

          {/* Nav Links */}
          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-[#B5B5B5]">
            <button onClick={() => scrollToSection('about')} className="hover:text-white transition-colors cursor-pointer">About</button>
            <button onClick={() => setActivePolicyModal('privacy')} className="hover:text-white transition-colors cursor-pointer">Privacy Policy</button>
            <button onClick={() => setActivePolicyModal('terms')} className="hover:text-white transition-colors cursor-pointer">Terms & Conditions</button>
            <a href="mailto:team@cinelith.com" className="hover:text-white transition-colors">team@cinelith.com</a>
          </div>

          {/* Social Icons */}
          <div className="flex items-center gap-4 text-[#B5B5B5]">
            <a href="https://www.instagram.com/cinelithofficial" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors" title="Instagram @cinelithofficial">
              <Instagram className="w-4 h-4" />
            </a>
            <a href="mailto:team@cinelith.com" className="hover:text-white transition-colors" title="Email team@cinelith.com">
              <Mail className="w-4 h-4" />
            </a>
          </div>

        </div>
      </footer>

      {/* Policy Modal */}
      <AnimatePresence>
        {activePolicyModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#121018] border border-[#F5BF26]/30 rounded-3xl p-6 md:p-8 max-w-2xl w-full max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl relative text-left"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <h3 className="text-xl font-black text-white">
                  {activePolicyModal === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
                </h3>
                <button
                  onClick={() => setActivePolicyModal(null)}
                  className="p-1 rounded-full hover:bg-white/10 text-gray-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {activePolicyModal === 'privacy' ? (
                <div className="space-y-3 text-xs md:text-sm text-gray-300 leading-relaxed font-medium">
                  <p>At <b>CINELITH</b>, we respect your privacy and are committed to protecting your personal data.</p>
                  <h4 className="font-bold text-white text-sm pt-2">1. Data Collection</h4>
                  <p>When you join our early access waitlist, we collect your name, email address, country, and favorite movie. This information is strictly used to assign your Founding Member ID and send pre-launch invitations.</p>
                  <h4 className="font-bold text-white text-sm pt-2">2. Data Security & Sharing</h4>
                  <p>We never sell, rent, or trade your personal information with third parties. All stored data is encrypted in cloud databases.</p>
                  <h4 className="font-bold text-white text-sm pt-2">3. Contact</h4>
                  <p>If you have any questions regarding your data or wish to remove your waitlist spot, please contact <a href="mailto:team@cinelith.com" className="text-[#F5BF26] underline">team@cinelith.com</a>.</p>
                </div>
              ) : (
                <div className="space-y-3 text-xs md:text-sm text-gray-300 leading-relaxed font-medium">
                  <p>Welcome to <b>CINELITH</b>. By accessing our pre-launch portal, you agree to these Terms & Conditions.</p>
                  <h4 className="font-bold text-white text-sm pt-2">1. Early Access & Founding Member Perks</h4>
                  <p>Founding Member passes are non-transferable and grant priority access during closed beta testing waves.</p>
                  <h4 className="font-bold text-white text-sm pt-2">2. Community Guidelines</h4>
                  <p>CINELITH promotes constructive film analysis. Harassment, spam, or intentional spoiler posting outside designated spoiler threads will result in pass revocation.</p>
                  <h4 className="font-bold text-white text-sm pt-2">3. Modifications</h4>
                  <p>CINELITH reserves the right to update features, platform roadmap dates, and pre-launch perks prior to official release.</p>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default Landing;
