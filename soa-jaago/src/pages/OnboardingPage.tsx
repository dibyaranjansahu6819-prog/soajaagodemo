// SOA JAAGO — Onboarding Page (Member / Teacher)
import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import './OnboardingPage.css';

type Profession = 'Student' | 'Working Professional' | 'Local Community' | '';

export default function OnboardingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isTeacher = searchParams.get('role') === 'teacher';
  const { login } = useApp();

  const [fullName, setFullName] = useState('Rohan');
  const [email] = useState('rohan@soa.ac.in');
  const [mobile, setMobile] = useState('');
  const [profession, setProfession] = useState<Profession>('');

  // Student fields
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('');
  const [year, setYear] = useState('');
  const [regNo, setRegNo] = useState('');

  // Working Professional
  const [organization, setOrganization] = useState('');

  // Local Community
  const [area, setArea] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTeacher) {
      login('teacher');
      navigate('/faculty');
    } else {
      login('member');
      navigate('/dashboard');
    }
  };

  return (
    <div className="onboarding-page">
      <div className="onboarding-card">
        {/* Logo */}
        <div className="onboarding-logo">
          <img src="/images/jaago-logo.jpg" alt="JAAGO" style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'cover' }} />
          <span className="onboarding-logo-text">JAAGO</span>
        </div>

        <h1 className="onboarding-title">Complete Your Profile</h1>
        <p className="onboarding-subtitle">
          {isTeacher
            ? 'Set up your faculty/organization profile to get started.'
            : 'Tell us a little about yourself to personalize your JAAGO experience.'}
        </p>

        <form className="onboarding-form" onSubmit={handleSubmit}>
          {/* Full Name */}
          <div className="onboarding-field">
            <label>Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              placeholder="Enter your full name"
              required
            />
          </div>

          {/* Email — disabled */}
          <div className="onboarding-field">
            <label>Email</label>
            <input type="email" value={email} disabled />
          </div>

          {/* Mobile */}
          <div className="onboarding-field">
            <label>Mobile</label>
            <div className="onboarding-phone-row">
              <div className="onboarding-phone-prefix">+91</div>
              <input
                className="onboarding-phone-input"
                type="tel"
                value={mobile}
                onChange={e => setMobile(e.target.value)}
                placeholder="98765 43210"
                required
              />
            </div>
          </div>

          {/* Profession */}
          <div className="onboarding-field">
            <label>Profession</label>
            <select
              value={profession}
              onChange={e => setProfession(e.target.value as Profession)}
              required
            >
              <option value="" disabled>Select your profession</option>
              <option value="Student">Student</option>
              <option value="Working Professional">Working Professional</option>
              <option value="Local Community">Local Community</option>
            </select>
          </div>

          {/* Conditional fields based on profession */}
          {profession === 'Student' && (
            <>
              <div className="onboarding-divider" />
              <span className="onboarding-section-label">Academic Details</span>

              <div className="onboarding-field">
                <label>College</label>
                <select value={college} onChange={e => setCollege(e.target.value)} required>
                  <option value="" disabled>Select your college</option>
                  <option value="SOA ITER">SOA ITER</option>
                  <option value="KIIT">KIIT</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="onboarding-row">
                <div className="onboarding-field">
                  <label>Degree / Branch</label>
                  <select value={branch} onChange={e => setBranch(e.target.value)} required>
                    <option value="" disabled>Select</option>
                    <option value="B.Tech CSE">B.Tech CSE</option>
                    <option value="B.Tech ECE">B.Tech ECE</option>
                    <option value="B.Tech ME">B.Tech ME</option>
                    <option value="B.Tech EE">B.Tech EE</option>
                    <option value="B.Tech Civil">B.Tech Civil</option>
                    <option value="BBA">BBA</option>
                    <option value="MBA">MBA</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="onboarding-field">
                  <label>Year</label>
                  <select value={year} onChange={e => setYear(e.target.value)} required>
                    <option value="" disabled>Select</option>
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                  </select>
                </div>
              </div>

              <div className="onboarding-field">
                <label>Registration Number</label>
                <input
                  type="text"
                  value={regNo}
                  onChange={e => setRegNo(e.target.value)}
                  placeholder="e.g. 2201234567"
                  required
                />
              </div>
            </>
          )}

          {profession === 'Working Professional' && (
            <>
              <div className="onboarding-divider" />
              <span className="onboarding-section-label">Professional Details</span>
              <div className="onboarding-field">
                <label>Organization</label>
                <input
                  type="text"
                  value={organization}
                  onChange={e => setOrganization(e.target.value)}
                  placeholder="Enter your organization name"
                  required
                />
              </div>
            </>
          )}

          {profession === 'Local Community' && (
            <>
              <div className="onboarding-divider" />
              <span className="onboarding-section-label">Location Details</span>
              <div className="onboarding-field">
                <label>Area / Village</label>
                <input
                  type="text"
                  value={area}
                  onChange={e => setArea(e.target.value)}
                  placeholder="e.g. Chandaka, Jatni"
                  required
                />
              </div>
            </>
          )}

          <button type="submit" className="onboarding-submit">
            Complete Sign-Up →
          </button>
        </form>
      </div>
    </div>
  );
}
