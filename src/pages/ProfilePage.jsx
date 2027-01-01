import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  GraduationCap,
  HeartPulse,
  Landmark,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from "lucide-react";

const PROFILE_SECTIONS = [
  { id: "all", label: "All Sections", icon: Layers },
  { id: "personal", label: "Personal", icon: UserCheck },
  { id: "professional", label: "Work & Chain", icon: Briefcase },
  { id: "education", label: "Education & Skills", icon: GraduationCap },
  { id: "banking", label: "Bank & Statutory", icon: Landmark },
  { id: "update", label: "Docs & Edit", icon: FileText },
];

function InfoTile({ icon: Icon, label, value, mono = false, accent = "text-brand-600 dark:text-indigo-300" }) {
  return (
    <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/60 transition-all hover:border-brand-400/70 hover:bg-white dark:hover:bg-slate-800/80">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {Icon && <Icon className={`w-3.5 h-3.5 ${accent} shrink-0`} />}
        <span className="truncate">{label}</span>
      </div>
      <div
        className={`mt-1 text-xs font-extrabold text-slate-900 dark:text-white break-words ${
          mono ? "font-mono tracking-tight" : ""
        }`}
      >
        {value || <span className="text-slate-400 font-medium">Not provided</span>}
      </div>
    </div>
  );
}

export default function ProfilePage({
  profile,
  workspace,
  profileForm,
  setProfileForm,
  avatarUpload,
  setAvatarUpload,
  savingProfile,
  profileNotice,
  profileError,
  onSaveProfile,
  onUploadAvatar,
}) {
  const [activeSection, setActiveSection] = useState("all");
  const [photoZoom, setPhotoZoom] = useState(null);
  const [localPreview, setLocalPreview] = useState("");
  const [avatarImgErr, setAvatarImgErr] = useState(false);

  useEffect(() => {
    if (!avatarUpload) {
      setLocalPreview("");
      return;
    }
    const url = URL.createObjectURL(avatarUpload);
    setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarUpload]);

  const pendingPhotoReq = (workspace?.pending_profile_requests || []).find(
    (pr) => pr.status === "pending" && pr.requested_avatar_url
  );

  const previewAvatarUrl =
    localPreview || profile?.avatar_url || pendingPhotoReq?.requested_avatar_url || "";

  useEffect(() => {
    setAvatarImgErr(false);
  }, [previewAvatarUrl]);

  const edu = profile?.education_details || {};
  const prevExp = profile?.previous_experience || {};
  const showSec = (key) => activeSection === "all" || activeSection === key;

  const reportingChainText = [
    profile?.assigned_tl_name && `TL: ${profile.assigned_tl_name}`,
    profile?.assigned_deputy_manager_name && `Dy. Mgr: ${profile.assigned_deputy_manager_name}`,
    profile?.manager_name && `Mgr: ${profile.manager_name}`,
    profile?.assigned_hod_name && `HOD: ${profile.assigned_hod_name}`,
    profile?.assigned_hr_name && `HR: ${profile.assigned_hr_name}`,
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <div className="space-y-6 text-xs">
      {/* Futuristic Motion Hero Card with SVG Circuitry + Taller Portrait Photo */}
      <div className="profile-motion-card relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 border border-indigo-400/25 p-6 sm:p-8 text-white shadow-2xl">
        {/* Animated High-Tech SVG Background Vectors */}
        <svg
          className="hero-svg-float pointer-events-none absolute inset-0 w-full h-full opacity-25"
          viewBox="0 0 900 340"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="gbtHeroLine" x1="0" y1="0" x2="900" y2="340" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <pattern id="gbtTechGrid" width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M 36 0 L 0 0 0 36" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="0.7" />
            </pattern>
          </defs>
          <rect width="900" height="340" fill="url(#gbtTechGrid)" />
          <path
            d="M-30 250 C 160 170, 320 310, 520 190 C 680 95, 810 185, 940 70"
            stroke="url(#gbtHeroLine)"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <path
            d="M-20 110 C 210 40, 420 200, 650 85 C 770 25, 850 65, 930 25"
            stroke="url(#gbtHeroLine)"
            strokeWidth="1.4"
            opacity="0.65"
          />
          <circle cx="760" cy="95" r="78" stroke="rgba(129,140,248,0.35)" strokeWidth="1.2" />
          <circle cx="760" cy="95" r="48" stroke="rgba(52,211,153,0.45)" strokeWidth="1.2" strokeDasharray="4 4" />
          <circle cx="150" cy="240" r="5" fill="#34d399" />
          <circle cx="520" cy="190" r="5" fill="#818cf8" />
          <circle cx="760" cy="95" r="6" fill="#38bdf8" />
        </svg>

        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-emerald-500/20 blur-3xl" />

        <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-center gap-6 sm:gap-8">
          {/* Tall Vertical Portrait Profile Image (not circular) */}
          <div className="relative shrink-0 group">
            <div className="absolute -inset-1 rounded-[28px] bg-gradient-to-br from-indigo-400 via-sky-400 to-emerald-400 opacity-75 blur-sm group-hover:opacity-100 transition duration-300" />
            <div className="relative w-32 h-44 sm:w-36 sm:h-48 rounded-[26px] overflow-hidden border-2 border-white/30 bg-slate-900 shadow-2xl flex items-center justify-center">
              {previewAvatarUrl && !avatarImgErr ? (
                <img
                  src={previewAvatarUrl}
                  alt={profile?.full_name}
                  onError={() => setAvatarImgErr(true)}
                  onClick={() =>
                    setPhotoZoom({
                      url: previewAvatarUrl,
                      name: profile?.full_name || "Employee Portrait",
                    })
                  }
                  className="w-full h-full avatar-hq cursor-zoom-in transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="text-3xl font-extrabold text-indigo-200 tracking-wider">
                  {(profile?.full_name || "GB").slice(0, 2).toUpperCase()}
                </div>
              )}

              {savingProfile && (
                <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center gap-1.5 text-[10px] font-bold text-white">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-300" />
                  <span>Uploading...</span>
                </div>
              )}

              {!profile?.avatar_url && pendingPhotoReq?.requested_avatar_url && !localPreview && (
                <div className="absolute top-2 left-2 right-2 text-center px-2 py-0.5 rounded-full bg-amber-500/90 text-slate-950 font-extrabold text-[9px] uppercase tracking-wide shadow">
                  Pending HR Approval
                </div>
              )}

              <label
                className="absolute bottom-2.5 right-2.5 p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg cursor-pointer transition transform hover:scale-105"
                title="Upload or Change Portrait Photo"
              >
                <Camera className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/*"
                  disabled={savingProfile}
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0] || null;
                    e.target.value = "";
                    if (!f) return;
                    setAvatarUpload(f);
                    if (onUploadAvatar) {
                      await onUploadAvatar(f);
                    }
                  }}
                />
              </label>

              {previewAvatarUrl && !avatarImgErr && (
                <button
                  type="button"
                  onClick={() =>
                    setPhotoZoom({
                      url: previewAvatarUrl,
                      name: profile?.full_name || "Employee Portrait",
                    })
                  }
                  className="absolute bottom-2.5 left-2.5 p-2 rounded-xl bg-black/55 hover:bg-black/80 text-white shadow transition"
                  title="View Full-Resolution Photo"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Beside Portrait: Minimal Executive Identity Details Only */}
          <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[10px] font-extrabold uppercase tracking-wider ${
                profile?.onboarding_review_status === "pending_hr"
                  ? "text-amber-300"
                  : profile?.onboarding_review_status === "rejected"
                  ? "text-rose-300"
                  : "text-emerald-300"
              }`}
            >
              <BadgeCheck className="w-3.5 h-3.5" />
              {profile?.onboarding_review_status === "pending_hr"
                ? "Submitted — Pending HR Verification"
                : profile?.onboarding_review_status === "rejected"
                ? "HR Rejected — Update Required"
                : "Verified Employee Profile"}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate">
              {profile?.full_name}
            </h1>

            <div className="text-sm sm:text-base font-bold text-indigo-200 truncate">
              {profile?.designation || profile?.position_label}
              {profile?.position_label && profile?.designation && profile.designation !== profile.position_label
                ? ` • ${profile.position_label}`
                : ""}
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 font-mono font-extrabold text-xs text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                {profile?.employee_code}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-slate-100 max-w-full truncate">
                <Mail className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span className="truncate">{profile?.email || profile?.work_email || "No email"}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Immediate Upload / Error Feedback */}
      {(profileNotice || profileError || avatarImgErr) && (
        <div
          className={`p-3.5 rounded-2xl border font-bold flex items-center gap-2 text-xs ${
            profileError || avatarImgErr
              ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200"
              : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
          }`}
        >
          {profileError || avatarImgErr ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>
            {profileError ||
              (avatarImgErr
                ? "Could not load your portrait image from storage. Click the Camera icon to upload a fresh photo."
                : profileNotice)}
          </span>
        </div>
      )}

      {/* Interactive Section Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {PROFILE_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`px-3.5 py-2 rounded-xl border font-bold inline-flex items-center gap-1.5 transition-all duration-200 ${
                active
                  ? "bg-brand-600 border-brand-600 text-white shadow-sm scale-[1.02]"
                  : "glass-option text-slate-700 dark:text-slate-200 hover:border-brand-400"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {sec.label}
            </button>
          );
        })}
      </div>

      {/* Section-Wise Structured Data Grids */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Section 1: Personal Details */}
          {showSec("personal") && (
            <section className="profile-motion-card glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Personal &amp; Contact Information
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Identity, communication channels, emergency &amp; address records
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <InfoTile icon={UserCheck} label="Full Legal Name" value={profile?.full_name} />
                <InfoTile icon={Mail} label="Personal Email" value={profile?.personal_email} />
                <InfoTile icon={Phone} label="Primary Mobile" value={profile?.phone} mono />
                <InfoTile icon={Phone} label="Alternate Phone" value={profile?.alternate_phone} mono />
                <InfoTile icon={Sparkles} label="Date of Birth" value={profile?.date_of_birth} mono />
                <InfoTile icon={Users} label="Gender & Marital Status" value={[profile?.gender, profile?.marital_status].filter(Boolean).join(" • ")} />
                <InfoTile icon={HeartPulse} label="Blood Group" value={profile?.blood_group} />
                <InfoTile icon={Phone} label="Emergency Contact" value={profile?.emergency_contact} />
                <div className="sm:col-span-2 grid sm:grid-cols-2 gap-3">
                  <InfoTile icon={MapPin} label="Present Address" value={profile?.address || profile?.present_address} />
                  <InfoTile icon={MapPin} label="Permanent Address" value={profile?.permanent_address} />
                </div>
              </div>
            </section>
          )}

          {/* Section 2: Professional & Reporting Chain */}
          {showSec("professional") && (
            <section className="profile-motion-card glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Professional &amp; Workplace Assignment
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Role, shift schedule, department &amp; reporting hierarchy
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <InfoTile icon={CreditCard} label="Employee ID" value={profile?.employee_code} mono />
                <InfoTile icon={Mail} label="Official Email" value={profile?.email || profile?.work_email} />
                <InfoTile icon={Award} label="Designation" value={profile?.designation} />
                <InfoTile icon={ShieldCheck} label="Position Rank" value={profile?.position_label || profile?.role_label} />
                <InfoTile icon={Building2} label="Department" value={profile?.department} />
                <InfoTile icon={Briefcase} label="Employment Type" value={profile?.employment_type_label} />
                <InfoTile icon={Sparkles} label="Assigned Shift" value={profile?.shift_label} />
                <InfoTile icon={Building2} label="Work Mode" value={profile?.work_mode_label} />
                <InfoTile icon={Sparkles} label="Date of Joining" value={profile?.date_of_joining} mono />
                <InfoTile icon={BadgeCheck} label="ID Verification Code" value={profile?.verification_code} mono />
                <div className="sm:col-span-2">
                  <InfoTile
                    icon={Users}
                    label="Assigned Reporting Chain & HR"
                    value={reportingChainText || profile?.reporting_manager}
                  />
                </div>
              </div>
            </section>
          )}

          {/* Section 3: Education, Experience & Skills */}
          {showSec("education") && (
            <section className="profile-motion-card glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Education, Qualifications &amp; Experience
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Academic credentials, technical skills &amp; prior employment
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <InfoTile icon={GraduationCap} label="Course & Specialization" value={[edu.course, edu.specialization].filter(Boolean).join(" — ")} />
                <InfoTile icon={Building2} label="University / Board" value={edu.university_name} />
                <InfoTile icon={Building2} label="College / Institute" value={edu.institute_name} />
                <InfoTile
                  icon={Sparkles}
                  label="Duration & Status"
                  value={
                    edu.starting_year || edu.passing_year
                      ? `${edu.starting_year || "?"} – ${edu.passing_year || "?"} (${edu.course_status || "completed"})`
                      : ""
                  }
                />
                <div className="sm:col-span-2">
                  <InfoTile icon={Sparkles} label="Skills & Core Competencies" value={profile?.skills} />
                </div>
                <InfoTile
                  icon={Briefcase}
                  label="Previous Company & Role"
                  value={[prevExp.previous_company, prevExp.previous_role].filter(Boolean).join(" — ")}
                />
                <InfoTile
                  icon={Award}
                  label="Prior Experience"
                  value={prevExp.experience_years ? `${prevExp.experience_years} years` : ""}
                />
              </div>

              {profile?.certificate_url && (
                <a
                  href={profile.certificate_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 font-bold hover:bg-brand-100 transition"
                >
                  <FileCheck2 className="w-4 h-4" /> View Uploaded Marksheet / Provisional Certificate
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </section>
          )}

          {/* Section 4: Banking & Statutory Compliance */}
          {showSec("banking") && (
            <section className="profile-motion-card glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                    <Landmark className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Banking, Tax &amp; Statutory Compliance
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Masked payout banking, PAN, Aadhaar, PF &amp; ESIC details
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <InfoTile icon={Landmark} label="Bank Name" value={profile?.bank_name} />
                <InfoTile icon={CreditCard} label="Bank Account (Masked)" value={profile?.bank_account_masked} mono />
                <InfoTile icon={Landmark} label="IFSC Code" value={profile?.ifsc_code} mono />
                <InfoTile icon={CreditCard} label="PAN (Masked)" value={profile?.pan_masked} mono />
                <InfoTile icon={ShieldCheck} label="Aadhaar (Masked)" value={profile?.aadhaar_masked} mono />
                <InfoTile icon={ShieldCheck} label="UAN Number" value={profile?.uan_number} mono />
                <InfoTile
                  icon={FileCheck2}
                  label="PF Status & Account"
                  value={profile?.pf_applicable ? `Applicable (${profile?.pf_number || "Pending No."})` : "Not Applicable"}
                />
                <InfoTile
                  icon={FileCheck2}
                  label="ESIC Status & IP No."
                  value={profile?.esic_applicable ? `Applicable (${profile?.esic_number || "Pending No."})` : "Not Applicable"}
                />
              </div>
            </section>
          )}
        </div>

        {/* Right Column: HR-Approved Edit Request + Pending Request Tracker */}
        {showSec("update") && (
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={onSaveProfile}
              className="profile-motion-card glass-surface rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-200/70 dark:border-slate-700/70 pb-3">
                <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Request Profile / Photo Update
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Verified by Assigned HR ({profile?.assigned_hr_name || "HR Desk"})
                  </p>
                </div>
              </div>

              {profileNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                  {profileNotice}
                </div>
              )}

              {avatarUpload && (
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold flex items-center justify-between gap-2">
                  <span className="truncate">New portrait selected: {avatarUpload.name}</span>
                  <button
                    type="button"
                    onClick={() => setAvatarUpload(null)}
                    className="text-rose-600 hover:underline shrink-0"
                  >
                    Clear
                  </button>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Primary Phone</label>
                  <input
                    type="text"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Alternate Phone</label>
                  <input
                    type="text"
                    value={profileForm.alternate_phone}
                    onChange={(e) => setProfileForm({ ...profileForm, alternate_phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Personal Email</label>
                  <input
                    type="email"
                    value={profileForm.personal_email || ""}
                    onChange={(e) => setProfileForm({ ...profileForm, personal_email: e.target.value })}
                    placeholder="personal@gmail.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
                  <input
                    type="text"
                    value={profileForm.blood_group}
                    onChange={(e) => setProfileForm({ ...profileForm, blood_group: e.target.value })}
                    placeholder="O+, A+, B+"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Emergency Contact</label>
                  <input
                    type="text"
                    value={profileForm.emergency_contact}
                    onChange={(e) => setProfileForm({ ...profileForm, emergency_contact: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Skills / Tech Stack</label>
                  <input
                    type="text"
                    value={profileForm.skills || ""}
                    onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })}
                    placeholder="React, Python, Operations, Accounting..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Present Address</label>
                  <textarea
                    rows={2}
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Permanent Address</label>
                  <textarea
                    rows={2}
                    value={profileForm.permanent_address}
                    onChange={(e) => setProfileForm({ ...profileForm, permanent_address: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Reason for Update (Sent to HR)</label>
                  <input
                    type="text"
                    value={profileForm.reason}
                    onChange={(e) => setProfileForm({ ...profileForm, reason: e.target.value })}
                    placeholder="e.g. Updated residential address / new portrait headshot"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold shadow-sm disabled:opacity-60"
              >
                {savingProfile ? "Submitting Request..." : "Submit Changes for HR Approval"}
              </button>
            </form>

            {(workspace?.pending_profile_requests || []).length > 0 && (
              <div className="profile-motion-card glass-surface rounded-2xl p-5 space-y-3">
                <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Profile &amp; Photo Change History
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {workspace.pending_profile_requests.map((pr) => (
                    <div
                      key={pr.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {pr.requested_avatar_url && (
                            <img
                              src={pr.requested_avatar_url}
                              alt="Pending upload"
                              className="w-8 h-8 rounded-lg avatar-hq border border-slate-200 shrink-0"
                            />
                          )}
                          <span className="font-bold text-slate-800 truncate">
                            {pr.reason || "Profile / Photo Change"}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                            pr.status === "approved"
                              ? "bg-emerald-50 text-emerald-700"
                              : pr.status === "rejected"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {pr.status}
                        </span>
                      </div>
                      {pr.review_note && (
                        <div className="text-[11px] text-slate-500">HR Note: {pr.review_note}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-Res Photo Lightbox */}
      {photoZoom && (
        <div
          onClick={() => setPhotoZoom(null)}
          className="fixed inset-0 z-[110] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl p-4 max-w-2xl w-full shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                {photoZoom.name}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={photoZoom.url}
                  target="_blank"
                  rel="noreferrer"
                  download
                  className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 text-xs font-bold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Original
                </a>
                <button
                  type="button"
                  onClick={() => setPhotoZoom(null)}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden max-h-[75vh]">
              <img
                src={photoZoom.url}
                alt={photoZoom.name}
                className="max-w-full max-h-[75vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
