import React, { useState } from "react";
import {
  Briefcase,
  Camera,
  CheckCircle2,
  FileText,
  GraduationCap,
  Landmark,
  Loader2,
  LogOut,
  MapPin,
  ShieldCheck,
  Upload,
  UserCheck,
} from "lucide-react";
import { submitEmployeeOnboarding } from "../services/api";
import ThemeToggle from "../components/ThemeToggle";

export default function OnboardingProfilePage({ token, profile, onCompleted, onLogout }) {
  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [email, setEmail] = useState(
    profile?.official_mail_address || profile?.work_email || profile?.email || ""
  );
  const [personalEmail, setPersonalEmail] = useState(profile?.personal_email || "");
  const [phone, setPhone] = useState(profile?.phone || "");
  const [alternatePhone, setAlternatePhone] = useState(profile?.alternate_phone || "");
  const [dateOfBirth, setDateOfBirth] = useState(profile?.date_of_birth || "");
  const [gender, setGender] = useState(profile?.gender || "");
  const [maritalStatus, setMaritalStatus] = useState(profile?.marital_status || "");
  const [bloodGroup, setBloodGroup] = useState(profile?.blood_group || "");
  const [emergencyContact, setEmergencyContact] = useState(profile?.emergency_contact || "");

  const [universityName, setUniversityName] = useState(profile?.education_details?.university_name || "");
  const [instituteName, setInstituteName] = useState(profile?.education_details?.institute_name || "");
  const [course, setCourse] = useState(profile?.education_details?.course || "");
  const [specialization, setSpecialization] = useState(profile?.education_details?.specialization || "");
  const [courseStatus, setCourseStatus] = useState(profile?.education_details?.course_status || "completed");
  const [startingYear, setStartingYear] = useState(profile?.education_details?.starting_year || "");
  const [passingYear, setPassingYear] = useState(profile?.education_details?.passing_year || "");

  const [skills, setSkills] = useState(profile?.skills || "");
  const [previousCompany, setPreviousCompany] = useState(profile?.previous_experience?.previous_company || "");
  const [previousRole, setPreviousRole] = useState(profile?.previous_experience?.previous_role || "");
  const [experienceYears, setExperienceYears] = useState(profile?.previous_experience?.experience_years || "");
  const [linkedinUrl, setLinkedinUrl] = useState(profile?.previous_experience?.linkedin_url || "");
  const [bio, setBio] = useState(profile?.previous_experience?.bio || "");

  const [bankName, setBankName] = useState(profile?.bank_name || "");
  const [bankAccount, setBankAccount] = useState(profile?.bank_account_masked || "");
  const [ifscCode, setIfscCode] = useState(profile?.ifsc_code || "");
  const [panMasked, setPanMasked] = useState(profile?.pan_masked || "");
  const [aadhaarMasked, setAadhaarMasked] = useState(profile?.aadhaar_masked || "");
  const [uanNumber, setUanNumber] = useState(profile?.uan_number || "");

  const [presentAddress, setPresentAddress] = useState(profile?.address || "");
  const [sameAsPresent, setSameAsPresent] = useState(false);
  const [permanentAddress, setPermanentAddress] = useState(profile?.permanent_address || "");

  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(profile?.avatar_url || "");
  const [certFile, setCertFile] = useState(null);

  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const [showPolicyDrawer, setShowPolicyDrawer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError("Profile photo must be under 15 MB.");
      return;
    }
    setAvatarFile(file);
    const url = URL.createObjectURL(file);
    setAvatarPreview(url);
  };

  const handleToggleSameAddress = (checked) => {
    setSameAsPresent(checked);
    if (checked) {
      setPermanentAddress(presentAddress);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!avatarFile && !profile?.avatar_url) {
      setError("Please upload your recent profile photograph (for your ID card & profile).");
      return;
    }
    if (!certFile && !profile?.certificate_url) {
      setError("Please upload your latest Marksheet or Provisional Certificate.");
      return;
    }
    if (!acceptedPolicies) {
      setError("You must accept the GramBasket Privacy Policy and Terms & Conditions.");
      return;
    }

    const fd = new FormData();
    fd.append("full_name", fullName.trim());
    fd.append("email", email.trim());
    if (personalEmail.trim()) fd.append("personal_email", personalEmail.trim());
    fd.append("phone", phone.trim());
    fd.append("alternate_phone", alternatePhone.trim());
    if (dateOfBirth) fd.append("date_of_birth", dateOfBirth);
    if (gender) fd.append("gender", gender);
    if (maritalStatus) fd.append("marital_status", maritalStatus);
    fd.append("blood_group", bloodGroup.trim());
    fd.append("emergency_contact", emergencyContact.trim() || alternatePhone.trim());
    fd.append("university_name", universityName.trim());
    fd.append("institute_name", instituteName.trim());
    fd.append("course", course.trim());
    fd.append("specialization", specialization.trim());
    fd.append("course_status", courseStatus);
    fd.append("starting_year", startingYear.trim());
    fd.append("passing_year", passingYear.trim());
    if (skills.trim()) fd.append("skills", skills.trim());
    if (previousCompany.trim()) fd.append("previous_company", previousCompany.trim());
    if (previousRole.trim()) fd.append("previous_role", previousRole.trim());
    if (experienceYears.trim()) fd.append("experience_years", experienceYears.trim());
    if (linkedinUrl.trim()) fd.append("linkedin_url", linkedinUrl.trim());
    if (bio.trim()) fd.append("bio", bio.trim());
    if (bankName.trim()) fd.append("bank_name", bankName.trim());
    if (bankAccount.trim()) fd.append("bank_account_masked", bankAccount.trim());
    if (ifscCode.trim()) fd.append("ifsc_code", ifscCode.trim());
    if (panMasked.trim()) fd.append("pan_masked", panMasked.trim());
    if (aadhaarMasked.trim()) fd.append("aadhaar_masked", aadhaarMasked.trim());
    if (uanNumber.trim()) fd.append("uan_number", uanNumber.trim());
    fd.append("present_address", presentAddress.trim());
    fd.append("same_as_present", sameAsPresent ? "true" : "false");
    fd.append(
      "permanent_address",
      (sameAsPresent ? presentAddress : permanentAddress).trim()
    );
    fd.append("accepted_policies", "true");
    if (avatarFile) fd.append("avatar", avatarFile);
    if (certFile) fd.append("certificate_document", certFile);

    setSubmitting(true);
    try {
      const res = await submitEmployeeOnboarding(token, fd);
      onCompleted(res);
    } catch (err) {
      setError(err.message || "Could not complete onboarding submission.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 flex flex-col justify-between overflow-y-auto transition-colors duration-300">
      <header className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/logononame.png" alt="GramBasket" className="h-9 w-9 object-contain shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-900 truncate">
              Complete Your Employee Onboarding
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Employee ID: <strong className="font-mono text-brand-700">{profile?.employee_code}</strong> • {profile?.designation}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={onLogout}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* HR Onboarding Rejection Notice (if HR requested re-submission) */}
          {profile?.onboarding_review_status === "rejected" && (
            <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 space-y-2 shadow-sm text-xs">
              <div className="font-extrabold text-sm flex items-center gap-2">
                HR Requested Re-Submission of Your Onboarding Details
              </div>
              {profile?.onboarding_review_note && (
                <p className="font-semibold text-rose-800">
                  HR Review Note: {profile.onboarding_review_note}
                </p>
              )}
              {Array.isArray(profile?.onboarding_rejected_fields) &&
                profile.onboarding_rejected_fields.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold">Flagged sections to correct:</span>
                    {profile.onboarding_rejected_fields.map((sec) => (
                      <span
                        key={sec}
                        className="px-2.5 py-0.5 rounded-full bg-rose-200 text-rose-900 font-extrabold uppercase text-[10px]"
                      >
                        {sec.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                )}
            </div>
          )}

          {/* Read-only HR-entered Summary Card */}
          <div className="p-4 rounded-2xl bg-indigo-50/80 border border-indigo-200 text-xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-extrabold text-indigo-950">HR-Provisioned Appointment Details</div>
              <div className="text-[11px] text-indigo-800 mt-0.5">
                Position: <strong>{profile?.position_label || profile?.designation}</strong> • Dept:{" "}
                <strong>{profile?.department}</strong> • Salary:{" "}
                <strong>₹{profile?.monthly_salary || "0"}</strong> • Official Mail:{" "}
                <strong>{profile?.email || profile?.work_email}</strong>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white border border-indigo-200 font-mono font-bold text-indigo-700">
              {profile?.employee_code}
            </span>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {error}
            </div>
          )}

          {/* 1. Personal Details & Photo Upload */}
          <section className={`bg-white rounded-2xl border p-5 sm:p-6 shadow-card space-y-4 text-xs ${(profile?.onboarding_rejected_fields || []).includes("personal_photo") ? "border-rose-400 ring-2 ring-rose-300" : "border-slate-200"}`}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-brand-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  1. Personal Information & Official Photo
                </h2>
              </div>
              <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700">
                {profile?.employee_code}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
              <label className="w-32 shrink-0 flex flex-col items-center gap-2 cursor-pointer group">
                <div className="w-32 h-40 rounded-2xl border-2 border-dashed border-brand-400 bg-slate-50 overflow-hidden flex flex-col items-center justify-center text-slate-400 group-hover:border-brand-600">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Profile Preview"
                      className="w-full h-full avatar-hq"
                    />
                  ) : (
                    <>
                      <Camera className="w-6 h-6 text-brand-600 mb-1" />
                      <span className="text-[10px] font-bold text-center px-2">
                        Upload Photo *
                      </span>
                    </>
                  )}
                </div>
                <span className="text-[11px] font-bold text-brand-600 group-hover:underline">
                  {avatarPreview ? "Change Photo" : "Choose Image"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarChange}
                />
              </label>

              <div className="flex-1 grid sm:grid-cols-2 gap-3.5 w-full">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Mail (Auto-Assigned)</label>
                  <input
                    type="email"
                    readOnly
                    value={email}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 font-mono font-semibold cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Personal Email Address *</label>
                  <input
                    type="email"
                    required
                    value={personalEmail}
                    onChange={(e) => setPersonalEmail(e.target.value)}
                    placeholder="personal@gmail.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Non-Binary / Other">Non-Binary / Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Marital Status</label>
                  <select
                    value={maritalStatus}
                    onChange={(e) => setMaritalStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">Select</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Primary Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Alternate Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value)}
                    placeholder="Parent / secondary mobile"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
                  <input
                    type="text"
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    placeholder="O+, A+, B+, AB+"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Emergency Contact Name & Number</label>
                  <input
                    type="text"
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    placeholder="Name - +91 98..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 2. Highest Qualification & Marksheet / Provisional Upload */}
          <section className={`bg-white rounded-2xl border p-5 sm:p-6 shadow-card space-y-4 text-xs ${(profile?.onboarding_rejected_fields || []).includes("education_cert") ? "border-rose-400 ring-2 ring-rose-300" : "border-slate-200"}`}>
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <GraduationCap className="w-4 h-4 text-brand-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                2. Highest Qualification & Certificate Upload
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  University / Board Name *
                </label>
                <input
                  type="text"
                  required
                  value={universityName}
                  onChange={(e) => setUniversityName(e.target.value)}
                  placeholder="e.g. JNTU Kakinada / Acharya Nagarjuna Univ"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  College / Institute Name *
                </label>
                <input
                  type="text"
                  required
                  value={instituteName}
                  onChange={(e) => setInstituteName(e.target.value)}
                  placeholder="e.g. RVR & JC College of Engineering"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Course / Degree *</label>
                <input
                  type="text"
                  required
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="e.g. B.Tech / MCA / MBA / B.Sc"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Specialization *</label>
                <input
                  type="text"
                  required
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="e.g. Computer Science & Engineering"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Course Status *</label>
                <select
                  value={courseStatus}
                  onChange={(e) => setCourseStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                >
                  <option value="completed">Completed / Graduated</option>
                  <option value="pursuing">Currently Studying (Pursuing)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Starting Year *</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={startingYear}
                    onChange={(e) => setStartingYear(e.target.value.replace(/\D/g, ""))}
                    placeholder="2022"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {courseStatus === "pursuing" ? "Expected Passout Year *" : "Passing / Passout Year *"}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={passingYear}
                    onChange={(e) => setPassingYear(e.target.value.replace(/\D/g, ""))}
                    placeholder={courseStatus === "pursuing" ? "2027" : "2026"}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
            </div>

            <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-brand-500 bg-slate-50 cursor-pointer">
              <div className="flex items-center gap-3">
                {certFile ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                ) : (
                  <Upload className="w-6 h-6 text-brand-600 shrink-0" />
                )}
                <div>
                  <div className="font-bold text-slate-900">
                    {certFile
                      ? certFile.name
                      : "Upload Marksheet / Provisional Certificate *"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {courseStatus === "pursuing"
                      ? "Upload latest semester marksheet or bonafide certificate (PDF / Image)"
                      : "Upload degree provisional certificate or consolidated marksheet (PDF / Image)"}
                  </div>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 text-center">
                {certFile ? "Change Document" : "Browse File"}
              </span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => setCertFile(e.target.files?.[0] || null)}
              />
            </label>
          </section>

          {/* 3. Present & Permanent Address */}
          <section className={`bg-white rounded-2xl border p-5 sm:p-6 shadow-card space-y-4 text-xs ${(profile?.onboarding_rejected_fields || []).includes("address") ? "border-rose-400 ring-2 ring-rose-300" : "border-slate-200"}`}>
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <MapPin className="w-4 h-4 text-brand-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                3. Present & Permanent Address
              </h2>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Present Address *</label>
              <textarea
                rows={2}
                required
                value={presentAddress}
                onChange={(e) => {
                  setPresentAddress(e.target.value);
                  if (sameAsPresent) setPermanentAddress(e.target.value);
                }}
                placeholder="House No, Street, Area, City, State & PIN Code"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <label className="inline-flex items-center gap-2 font-bold text-brand-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sameAsPresent}
                onChange={(e) => handleToggleSameAddress(e.target.checked)}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-600"
              />
              Permanent address is same as present address
            </label>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Permanent Address *</label>
              <textarea
                rows={2}
                required
                disabled={sameAsPresent}
                value={sameAsPresent ? presentAddress : permanentAddress}
                onChange={(e) => setPermanentAddress(e.target.value)}
                placeholder="Permanent residential address"
                className={`w-full px-3 py-2 rounded-xl border border-slate-300 ${
                  sameAsPresent ? "bg-slate-100 text-slate-600" : "bg-white"
                }`}
              />
            </div>
          </section>

          {/* 4. Professional Skills & Work Experience + Banking / Statutory Details */}
          <section className={`bg-white rounded-2xl border p-5 sm:p-6 shadow-card space-y-4 text-xs ${((profile?.onboarding_rejected_fields || []).includes("banking_kyc") || (profile?.onboarding_rejected_fields || []).includes("skills_experience")) ? "border-rose-400 ring-2 ring-rose-300" : "border-slate-200"}`}>
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Briefcase className="w-4 h-4 text-brand-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                4. Professional Skills, Work Background &amp; Banking Details
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Key Skills &amp; Competencies *</label>
                <input
                  type="text"
                  required
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  placeholder="e.g. React, Python, Logistics, Tally, HR Operations"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Total Experience (Years)</label>
                <input
                  type="text"
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  placeholder="0 for Fresher, or e.g. 2.5"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Previous Company (If any)</label>
                <input
                  type="text"
                  value={previousCompany}
                  onChange={(e) => setPreviousCompany(e.target.value)}
                  placeholder="Company name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Previous Designation</label>
                <input
                  type="text"
                  value={previousRole}
                  onChange={(e) => setPreviousRole(e.target.value)}
                  placeholder="Previous job title"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">LinkedIn / Portfolio URL</label>
                <input
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Short Professional Bio</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Brief summary of your background and work focus..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 font-extrabold text-slate-800 mb-3">
                <Landmark className="w-4 h-4 text-emerald-600" />
                Payroll Bank &amp; Statutory KYC Identity
              </div>
              <div className="grid sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="HDFC / SBI / ICICI"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Account Number *</label>
                  <input
                    type="text"
                    required
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="Stored securely (masked)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">IFSC Code *</label>
                  <input
                    type="text"
                    required
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                    placeholder="HDFC0001234"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">PAN Number *</label>
                  <input
                    type="text"
                    required
                    value={panMasked}
                    onChange={(e) => setPanMasked(e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Aadhaar Number (12 digits) *</label>
                  <input
                    type="text"
                    required
                    value={aadhaarMasked}
                    onChange={(e) => setAadhaarMasked(e.target.value)}
                    placeholder="XXXX-XXXX-1234"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">UAN Number (Optional)</label>
                  <input
                    type="text"
                    value={uanNumber}
                    onChange={(e) => setUanNumber(e.target.value)}
                    placeholder="If prior PF exists"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 5. Policies Consent & Submit */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  5. GramBasket Privacy Policy & Terms of Employment
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPolicyDrawer((s) => !s)}
                className="text-xs font-bold text-brand-600 hover:underline inline-flex items-center gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                {showPolicyDrawer ? "Hide Policy Text" : "Read Policy & Terms"}
              </button>
            </div>

            {showPolicyDrawer && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-2 max-h-44 overflow-y-auto">
                <p>
                  <strong>GramBasket Privacy Policy (Employee Data):</strong> Personal identity records, qualification certificates, attendance logs, and profile photographs are collected strictly for HR verification, Virtual ID issuance, payroll compliance, and workplace security by GramBasket Private Limited.
                </p>
                <p>
                  <strong>Terms & Conditions:</strong> You certify that all details, photographs, and academic documents submitted are genuine and accurate. Misrepresentation or unauthorized disclosure of company credentials or merchant/customer records may lead to disciplinary action. Official HR queries: <strong>hr@grambasket.in</strong>.
                </p>
              </div>
            )}

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedPolicies}
                onChange={(e) => setAcceptedPolicies(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
              />
              <span className="font-semibold text-slate-700 leading-relaxed">
                I declare that the information and documents uploaded are authentic, and I agree to the{" "}
                <strong>GramBasket Private Limited Privacy Policy</strong> and{" "}
                <strong>Terms & Conditions</strong>.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Onboarding Details & Unlock Employee Workspace
            </button>
          </section>
        </form>
      </main>

      <footer className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3.5 text-[11px] text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-1">
        <div>© 2026 GramBasket Private Limited • CIN: U47912AP2025PTC120233</div>
        <div>Official HR: hr@grambasket.in • Made in Palnadu</div>
      </footer>
    </div>
  );
}
