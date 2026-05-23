import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    Mail,
    Phone,
    Calendar,
    ShieldCheck,
    BookOpen,
    Clock,
    TrendingUp,
    Award,
    Activity,
    MapPin,
    Loader2,
    AlertCircle,
    User,
    CheckCircle2,
    X,
    HelpCircle
} from 'lucide-react';

export default function StudentDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [student, setStudent] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showDeactivateModal, setShowDeactivateModal] = useState(false);
    const [deactivateMessage, setDeactivateMessage] = useState('');
    const [pendingCohortId, setPendingCohortId] = useState<string | null>(null);
    const [viewingQuizResult, setViewingQuizResult] = useState<any>(null);
    const [notification, setNotification] = useState<{ type: 'success' | 'error', message: string } | null>(null);

    const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

    const fetchStudentData = async () => {
        setLoading(true);
        try {
            const response = await fetch(`${API_URL}/students/${id}`, {
                headers: {
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });
            const data = await response.json();
            if (response.ok) {
                setStudent(data);
            } else {
                throw new Error(data.message || 'Failed to retrieve student profile.');
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const toggleActivation = async (cohortId: string, currentStatus: string, message?: string) => {
        const newStatus = currentStatus === 'inactive' ? 'active' : 'inactive';

        // If deactivating and no message yet, show modal
        if (newStatus === 'inactive' && !message) {
            setPendingCohortId(cohortId);
            setShowDeactivateModal(true);
            return;
        }

        try {
            const response = await fetch(`${API_URL}/cohorts/${cohortId}/students/${id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({
                    status: newStatus,
                    message: message
                })
            });

            if (response.ok) {
                setShowDeactivateModal(false);
                setDeactivateMessage('');
                setPendingCohortId(null);
                setNotification({ type: 'success', message: `Student status updated to ${newStatus}.` });
                fetchStudentData();
                setTimeout(() => setNotification(null), 4000);
            } else {
                const data = await response.json();
                setNotification({ type: 'error', message: data.message || 'Failed to update access status.' });
                setTimeout(() => setNotification(null), 4000);
            }
        } catch (err) {
            console.error('Toggle status error:', err);
            setNotification({ type: 'error', message: 'An error occurred while updating access.' });
            setTimeout(() => setNotification(null), 4000);
        }
    };

    const confirmDeactivation = () => {
        if (pendingCohortId) {
            toggleActivation(pendingCohortId, 'active', deactivateMessage);
        }
    };

    const [expandedCohortMap, setExpandedCohortMap] = useState<Record<string, boolean>>({});

    const toggleLessonCompletion = async (lessonId: string, currentCompleted: boolean) => {
        try {
            const response = await fetch(`${API_URL}/lessons/${lessonId}/complete`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({
                    student_id: student.id,
                    completed: !currentCompleted
                })
            });
            const data = await response.json();
            if (response.ok) {
                setNotification({ type: 'success', message: 'Lesson progress updated successfully.' });
                fetchStudentData(); 
            } else {
                setNotification({ type: 'error', message: data.message || 'Failed to update lesson progress.' });
            }
        } catch (err) {
            setNotification({ type: 'error', message: 'Network error updating progress.' });
        }
    };

    useEffect(() => {
        fetchStudentData();
    }, [id]);

    // Derived Metrics
    const validCohorts = student?.cohorts || [];
    const avgCompletion = validCohorts.length > 0
        ? Math.round(validCohorts.reduce((acc: number, c: any) => acc + Number(c.pivot?.progress || 0), 0) / validCohorts.length)
        : 0;

    const scoredLessons = student?.completed_lessons?.filter((l: any) => l.pivot?.score != null) || [];
    const avgQuizScore = scoredLessons.length > 0 
        ? Math.round(scoredLessons.reduce((acc: number, l: any) => acc + Number(l.pivot?.score), 0) / scoredLessons.length) 
        : 'N/A';

    return (
        <div className="student-details-container">
            <style>{`
                .student-details-container {
                    max-width: 1200px;
                    margin: 0 auto;
                    font-family: 'Inter', system-ui, -apple-system, sans-serif;
                }

                .back-link {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    color: #64748b;
                    text-decoration: none;
                    font-weight: 800;
                    font-size: 0.9rem;
                    margin-bottom: 2rem;
                    transition: all 0.3s;
                    background: none;
                    border: none;
                    cursor: pointer;
                    padding: 0;
                }

                .back-link:hover {
                    color: #0f172a;
                    transform: translateX(-4px);
                }

                .profile-header-premium {
                    background: white;
                    border: 1.5px solid #f1f5f9;
                    border-radius: 32px;
                    padding: 3rem;
                    display: flex;
                    gap: 3rem;
                    align-items: center;
                    margin-bottom: 2.5rem;
                    box-shadow: 0 10px 25px -5px rgba(0,0,0,0.02);
                }

                .avatar-massive {
                    width: 140px;
                    height: 140px;
                    background: linear-gradient(135deg, #1a4d3e, #2d5a4c);
                    border-radius: 45px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-size: 3.5rem;
                    font-weight: 950;
                    box-shadow: 0 20px 40px -10px rgba(26, 77, 62, 0.3);
                }

                .profile-info h1 {
                    margin: 0 0 0.5rem 0;
                    font-size: 2.5rem;
                    font-weight: 950;
                    color: #0f172a;
                    letter-spacing: -0.04em;
                }

                .status-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 6px 16px;
                    background: #f0fdf4;
                    color: #1a4d3e;
                    border-radius: 12px;
                    font-size: 0.85rem;
                    font-weight: 950;
                    margin-bottom: 1.5rem;
                }

                .contact-grid-mini {
                    display: flex;
                    gap: 2rem;
                    flex-wrap: wrap;
                }

                .contact-item-mini {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    color: #64748b;
                    font-size: 0.95rem;
                    font-weight: 600;
                }

                .details-layout {
                    display: grid;
                    grid-template-columns: 1fr 0.4fr;
                    gap: 2.5rem;
                }

                .card-premium-records {
                    background: white;
                    border: 1.5px solid #f1f5f9;
                    border-radius: 28px;
                    padding: 2.5rem;
                    margin-bottom: 2.5rem;
                }

                .card-title-records {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 2rem;
                }

                .card-title-records h3 {
                    margin: 0;
                    font-size: 1.25rem;
                    font-weight: 950;
                    color: #0f172a;
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }

                .enrollment-row {
                    display: flex;
                    align-items: center;
                    gap: 1.5rem;
                    padding: 1.5rem;
                    background: #fcfdfe;
                    border: 1.5px solid #f1f5f9;
                    border-radius: 20px;
                    margin-bottom: 1rem;
                    transition: all 0.3s;
                }

                .enrollment-row:hover {
                    border-color: #1a4d3e;
                    background: white;
                    transform: translateY(-2px);
                }

                .progress-ring-mini {
                    width: 50px;
                    height: 50px;
                    border-radius: 14px;
                    background: #f0fdf4;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #1a4d3e;
                    font-weight: 950;
                    font-size: 0.9rem;
                }

                .activity-item {
                    display: flex;
                    gap: 16px;
                    padding-bottom: 1.5rem;
                    border-left: 2px solid #f1f5f9;
                    margin-left: 10px;
                    padding-left: 20px;
                    position: relative;
                }

                .activity-item::before {
                    content: '';
                    position: absolute;
                    left: -7px;
                    top: 0;
                    width: 12px;
                    height: 12px;
                    background: white;
                    border: 2px solid #1a4d3e;
                    border-radius: 50%;
                }

                .activity-content div {
                    font-weight: 850;
                    color: #0f172a;
                    font-size: 0.95rem;
                }

                .activity-content span {
                    color: #94a3b8;
                    font-size: 0.8rem;
                    font-weight: 700;
                }

                .btn-secondary-outline {
                    background: transparent;
                    color: #475569;
                    border: 1.5px solid #f1f5f9;
                    padding: 0.6rem 1.2rem;
                    border-radius: 12px;
                    font-weight: 800;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    transition: all 0.3s;
                    font-size: 0.85rem;
                }

                .btn-secondary-outline:hover {
                    background: #f8fafc;
                    border-color: #cbd5e1;
                }

                .btn-toggle-active {
                    background: #f0fdf4;
                    color: #1a4d3e;
                    border: 1.5px solid #dcfce7;
                    padding: 0.6rem 1.2rem;
                    border-radius: 12px;
                    font-weight: 800;
                    cursor: pointer;
                    transition: all 0.3s;
                    font-size: 0.85rem;
                }

                .btn-toggle-active:hover {
                    background: #dcfce7;
                }

                .btn-toggle-inactive {
                    background: #fef2f2;
                    color: #b91c1c;
                    border: 1.5px solid #fee2e2;
                    padding: 0.6rem 1.2rem;
                    border-radius: 12px;
                    font-weight: 800;
                    cursor: pointer;
                    transition: all 0.3s;
                    font-size: 0.85rem;
                }

                .btn-toggle-inactive:hover {
                    background: #fee2e2;
                }

                .modal-overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0, 0, 0, 0.5);
                    backdrop-filter: blur(4px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 1000;
                }

                .modal-box {
                    background: white;
                    padding: 2.5rem;
                    border-radius: 28px;
                    width: 100%;
                    max-width: 500px;
                    box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25);
                }

                .modal-box h3 {
                    margin: 0 0 1rem 0;
                    font-weight: 950;
                    color: #0f172a;
                    font-size: 1.5rem;
                }

                .modal-box textarea {
                    width: 100%;
                    height: 120px;
                    padding: 1rem;
                    border: 1.5px solid #f1f5f9;
                    border-radius: 16px;
                    margin-bottom: 1.5rem;
                    font-family: inherit;
                    resize: none;
                }

                .modal-box textarea:focus {
                    outline: none;
                    border-color: #1a4d3e;
                }

                .modal-actions {
                    display: flex;
                    justify-content: flex-end;
                    gap: 12px;
                }

                .btn-confirm {
                    background: #ef4444;
                    color: white;
                    border: none;
                    padding: 0.75rem 1.5rem;
                    border-radius: 12px;
                    font-weight: 800;
                    cursor: pointer;
                }

                .btn-cancel {
                    background: #f1f5f9;
                    color: #64748b;
                    border: none;
                    padding: 0.75rem 1.5rem;
                    border-radius: 12px;
                    font-weight: 800;
                    cursor: pointer;
                }

                @media (max-width: 1024px) {
                    .profile-header-premium {
                        padding: 2rem;
                        gap: 2rem;
                    }
                    .avatar-massive {
                        width: 100px;
                        height: 100px;
                        font-size: 2.5rem;
                        border-radius: 32px;
                    }
                    .profile-info h1 {
                        font-size: 2rem;
                    }
                    .details-layout {
                        grid-template-columns: 1fr;
                    }
                }

                @media (max-width: 768px) {
                    .profile-header-premium {
                        flex-direction: column;
                        text-align: center;
                        padding: 2.5rem 1.5rem;
                    }
                    .contact-grid-mini {
                        justify-content: center;
                    }
                    .enrollment-row {
                        flex-direction: column;
                        align-items: flex-start;
                        gap: 1rem;
                    }
                    .enrollment-row > div:last-child {
                        width: 100%;
                        display: flex;
                        flex-direction: column;
                        gap: 0.75rem;
                    }
                    .enrollment-row button {
                        width: 100%;
                        justify-content: center;
                        height: 48px;
                    }
                    .card-premium-records {
                        padding: 1.5rem;
                    }
                    .metrics-grid {
                        grid-template-columns: 1fr !important;
                    }
                    .stat-box-mini {
                        min-width: 100%;
                    }
                }

                @media (max-width: 480px) {
                    .profile-info h1 {
                        font-size: 1.5rem;
                    }
                    .contact-grid-mini {
                        gap: 1rem;
                    }
                    .avatar-massive {
                        width: 80px;
                        height: 80px;
                        font-size: 2rem;
                    }
                }
            `}</style>

            <button onClick={() => navigate(-1)} className="back-link">
                <ArrowLeft size={18} /> Back to Students
            </button>

            {notification && (
                <div className="animate-slide-in" style={{
                    position: 'fixed',
                    top: '2rem',
                    right: '2rem',
                    zIndex: 1000,
                    padding: '1rem 1.5rem',
                    background: notification.type === 'success' ? '#f0fdf4' : '#fff1f2',
                    border: `1px solid ${notification.type === 'success' ? '#bbf7d0' : '#ffe4e6'}`,
                    color: notification.type === 'success' ? '#166534' : '#e11d48',
                    borderRadius: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.05)',
                    fontWeight: 700
                }}>
                    {notification.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                    <span>{notification.message}</span>
                    <button onClick={() => setNotification(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', display: 'flex' }}>
                        <X size={16} color={notification.type === 'success' ? '#166534' : '#e11d48'} />
                    </button>
                </div>
            )}

            {loading ? (
                <div style={{ padding: '8rem 0', textAlign: 'center' }}>
                    <Loader2 className="animate-spin" size={48} color="#1a4d3e" style={{ margin: '0 auto' }} />
                    <p style={{ marginTop: '1.5rem', fontWeight: 800, color: '#64748b' }}>Loading Profile...</p>
                </div>
            ) : error || !student ? (
                <div style={{ padding: '4rem', background: '#fff1f2', borderRadius: '32px', border: '1.5px solid #ffe4e6', textAlign: 'center' }}>
                    <AlertCircle size={40} color="#e11d48" style={{ margin: '0 auto 1rem' }} />
                    <h3 style={{ margin: 0, color: '#0f172a', fontWeight: 950 }}>Student Not Found</h3>
                    <p style={{ color: '#64748b', fontWeight: 600, margin: '8px 0 2rem' }}>{error || 'Unable to load student details.'}</p>
                    <button onClick={fetchStudentData} className="back-link" style={{ margin: '0 auto' }}>Try Again</button>
                </div>
            ) : (
                <>
                    <div className="profile-header-premium shadow-premium">
                        <div className="avatar-massive">
                            {student.name.charAt(0)}
                        </div>
                        <div className="profile-info">
                            <div className="status-pill">
                                <ShieldCheck size={16} /> Verified Student
                            </div>
                            <h1>{student.name}</h1>
                            <div className="contact-grid-mini">
                                <div className="contact-item-mini"><Mail size={18} /> {student.email}</div>
                                {student.phone && <div className="contact-item-mini"><Phone size={18} /> {student.phone}</div>}
                                <div className="contact-item-mini"><Calendar size={18} /> Member since {new Date(student.created_at).toLocaleDateString()}</div>
                                <div className="contact-item-mini"><MapPin size={18} /> Student Access</div>
                            </div>
                        </div>
                    </div>

                    <div className="details-layout">
                        <div className="main-records">
                            <div className="card-premium-records shadow-premium">
                                <div className="card-title-records">
                                    <h3><BookOpen size={20} color="#1a4d3e" /> Academic Enrollments</h3>
                                </div>

                                {student.cohorts && student.cohorts.length > 0 ? student.cohorts.map((cohort: any) => (
                                    <div key={cohort.id} style={{ marginBottom: '1rem' }}>
                                        <div className="enrollment-row" style={{ marginBottom: 0, borderRadius: expandedCohortMap[cohort.id] ? '20px 20px 0 0' : '20px' }}>
                                            <div className="progress-ring-mini">{Math.round(cohort.pivot?.progress || 0)}%</div>
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontWeight: 950, color: '#0f172a', fontSize: '1.1rem' }}>{cohort.name}</div>
                                                <div style={{ color: '#64748b', fontSize: '0.9rem', fontWeight: 600 }}>
                                                    {cohort.course?.title || 'General Curriculum'} • Joined {new Date(cohort.pivot?.created_at).toLocaleDateString()}
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                                                    <div style={{
                                                        fontSize: '0.75rem',
                                                        fontWeight: 850,
                                                        color: cohort.pivot?.status === 'inactive' ? '#ef4444' : '#10b981',
                                                        background: cohort.pivot?.status === 'inactive' ? '#fef2f2' : '#f0fdf4',
                                                        padding: '2px 8px',
                                                        borderRadius: '4px'
                                                    }}>
                                                        {cohort.pivot?.status?.toUpperCase() || 'ENROLLED'}
                                                    </div>
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', gap: '10px' }}>
                                                <button className="btn-secondary-outline" onClick={() => setExpandedCohortMap(p => ({ ...p, [cohort.id]: !p[cohort.id] }))}>
                                                    {expandedCohortMap[cohort.id] ? 'Hide Progress' : 'Manage Progress'}
                                                </button>
                                                <button
                                                    className={cohort.pivot?.status === 'inactive' ? "btn-toggle-active" : "btn-toggle-inactive"}
                                                    onClick={() => toggleActivation(cohort.id, cohort.pivot?.status)}
                                                >
                                                    {cohort.pivot?.status === 'inactive' ? 'Activate' : 'Deactivate'}
                                                </button>
                                            </div>
                                        </div>
                                        {expandedCohortMap[cohort.id] && (
                                            <div className="animate-fade-in-up" style={{ padding: '2.5rem', background: '#fcfdfe', border: '1.5px solid #f1f5f9', borderTop: 'none', borderRadius: '0 0 20px 20px', boxShadow: 'inset 0 4px 6px -4px rgba(0,0,0,0.02)' }}>
                                                <h4 style={{ margin: '0 0 1.5rem 0', color: '#0f172a', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <CheckCircle2 size={18} color="#1a4d3e" /> Curriculum Override Access
                                                </h4>
                                                <p style={{ margin: '0 0 2rem 0', color: '#64748b', fontSize: '0.85rem', fontWeight: 600 }}>Toggle the checkboxes below to manually apply or revoke completion status for a specific resource. This persists immediately to the backend and adjusts percentages automatically.</p>
                                                
                                                {cohort.course?.modules?.map((mod: any) => (
                                                    <div key={mod.id} style={{ marginBottom: '1.5rem', background: 'white', border: '1.5px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden' }}>
                                                        <div style={{ fontWeight: 800, color: '#1a4d3e', padding: '1rem 1.5rem', background: '#f8fafc', fontSize: '0.95rem', borderBottom: '1px solid #e2e8f0' }}>{mod.title}</div>
                                                        <div style={{ display: 'grid', padding: '1rem' }}>
                                                            {mod.lessons?.map((lesson: any) => {
                                                                const isCompleted = student?.completed_lessons?.some((cl: any) => cl.id === lesson.id);
                                                                return (
                                                                    <div key={lesson.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>
                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                                                            <button 
                                                                                onClick={() => toggleLessonCompletion(lesson.id, !!isCompleted)}
                                                                                style={{ width: '26px', height: '26px', borderRadius: '8px', border: `2px solid ${isCompleted ? '#10b981' : '#cbd5e1'}`, background: isCompleted ? '#10b981' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, transition: 'all 0.2s' }}
                                                                            >
                                                                                {isCompleted && <CheckCircle2 size={16} color="white" />}
                                                                            </button>
                                                                            <span style={{ fontWeight: 700, color: isCompleted ? '#94a3b8' : '#334155', fontSize: '0.9rem', textDecoration: isCompleted ? 'line-through' : 'none', transition: 'all 0.2s' }}>{lesson.title}</span>
                                                                        </div>
                                                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', background: '#f1f5f9', padding: '4px 8px', borderRadius: '6px' }}>{lesson.type}</span>
                                                                    </div>
                                                                );
                                                            })}
                                                            {(!mod.lessons || mod.lessons.length === 0) && (
                                                                <p style={{ margin: '0.5rem 1rem', color: '#94a3b8', fontSize: '0.85rem', fontStyle: 'italic', fontWeight: 600 }}>No lessons active in module...</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                                {(!cohort.course?.modules || cohort.course.modules.length === 0) && (
                                                    <p style={{ color: '#64748b', fontSize: '0.9rem', fontWeight: 600 }}>No curriculum data bound to this record.</p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )) : (
                                    <div style={{ textAlign: 'center', padding: '3rem', background: '#f8fafc', borderRadius: '24px', border: '2px dashed #e2e8f0' }}>
                                        <BookOpen size={32} color="#cbd5e1" style={{ marginBottom: '1rem' }} />
                                        <p style={{ color: '#64748b', fontWeight: 600 }}>No course enrollments found for this student.</p>
                                    </div>
                                )}
                            </div>

                            <div className="card-premium-records shadow-premium">
                                <div className="card-title-records">
                                    <h3><Award size={20} color="#1a4d3e" /> Learning Metrics</h3>
                                </div>
                                <div className="metrics-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1.5rem' }}>
                                    <div style={{ padding: '1.5rem', background: '#f8fafc', borderRadius: '20px', textAlign: 'center' }}>
                                        <TrendingUp size={24} color="#1a4d3e" style={{ marginBottom: '0.5rem' }} />
                                        <div style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: 900, textTransform: 'uppercase' }}>Avg. Completion</div>
                                        <div style={{ fontSize: '1.5rem', fontWeight: 950, color: '#0f172a' }}>
                                            {avgCompletion}%
                                        </div>
                                    </div>
                                    <div style={{ padding: '1.5rem', background: '#f8fafc', borderRadius: '20px', textAlign: 'center' }}>
                                        <Clock size={24} color="#1a4d3e" style={{ marginBottom: '0.5rem' }} />
                                        <div style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: 900, textTransform: 'uppercase' }}>Total Cohorts</div>
                                        <div style={{ fontSize: '1.5rem', fontWeight: 950, color: '#0f172a' }}>{student.cohorts?.length || 0}</div>
                                    </div>
                                    <div style={{ padding: '1.5rem', background: '#f8fafc', borderRadius: '20px', textAlign: 'center' }}>
                                        <Activity size={24} color="#1a4d3e" style={{ marginBottom: '0.5rem' }} />
                                        <div style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: 900, textTransform: 'uppercase' }}>Avg. Quiz Score</div>
                                        <div style={{ fontSize: '1.5rem', fontWeight: 950, color: '#0f172a' }}>
                                            {avgQuizScore}{avgQuizScore !== 'N/A' ? '%' : ''}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="card-premium-records shadow-premium">
                                <div className="card-title-records">
                                    <h3><HelpCircle size={20} color="#1a4d3e" /> Quiz Submissions</h3>
                                </div>

                                 {student.completed_lessons && student.completed_lessons.filter((l: any) => l.type === 'quiz' || (l.quiz_data && l.quiz_data !== 'null' && l.quiz_data !== '{}') || l.pivot?.score != null).length > 0 ? (
                                    <div style={{ display: 'grid', gap: '1rem' }}>
                                        {student.completed_lessons.filter((l: any) => l.type === 'quiz' || (l.quiz_data && l.quiz_data !== 'null' && l.quiz_data !== '{}') || l.pivot?.score != null).map((lesson: any) => (
                                            <div key={lesson.id} className="enrollment-row" style={{ marginBottom: 0 }}>
                                                <div className="progress-ring-mini" style={{ background: (lesson.pivot?.score || 0) >= (lesson.quiz_data?.pass_mark || 80) ? '#f0fdf4' : '#fef2f2', color: (lesson.pivot?.score || 0) >= (lesson.quiz_data?.pass_mark || 80) ? '#1a4d3e' : '#ef4444' }}>
                                                    {lesson.pivot?.score || 0}%
                                                </div>
                                                <div style={{ flex: 1 }}>
                                                    <div style={{ fontWeight: 950, color: '#0f172a', fontSize: '1.05rem' }}>{lesson.title}</div>
                                                    <div style={{ color: '#64748b', fontSize: '0.85rem', fontWeight: 700 }}>
                                                        Submitted on {new Date(lesson.pivot?.updated_at).toLocaleDateString()}
                                                    </div>
                                                </div>
                                                <button 
                                                    className="btn-secondary-outline" 
                                                    onClick={() => {
                                                        const quizData = typeof lesson.quiz_data === 'string' ? JSON.parse(lesson.quiz_data) : lesson.quiz_data;
                                                        const answers = typeof lesson.pivot.answers === 'string' ? JSON.parse(lesson.pivot.answers) : lesson.pivot.answers;
                                                        setViewingQuizResult({ ...lesson, quiz_data: quizData, pivot: { ...lesson.pivot, answers } });
                                                    }}
                                                >
                                                    Analysis <Activity size={14} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div style={{ textAlign: 'center', padding: '2rem', background: '#f8fafc', borderRadius: '20px', border: '2px dashed #e2e8f0' }}>
                                        <HelpCircle size={24} color="#cbd5e1" style={{ marginBottom: '0.5rem' }} />
                                        <p style={{ color: '#64748b', fontWeight: 600, fontSize: '0.9rem' }}>No quiz submissions available yet.</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="sidebar-records">
                            <div className="card-premium-records shadow-premium" style={{ padding: '2rem' }}>
                                <div className="card-title-records">
                                    <h3><User size={20} color="#1a4d3e" /> Profile Note</h3>
                                </div>
                                <p style={{ margin: 0, color: '#64748b', fontWeight: 600, lineHeight: 1.6 }}>
                                    Standard student account with access to enrolled cohorts and assignments.
                                </p>
                            </div>

                            <div className="card-premium-records shadow-premium" style={{ padding: '2rem' }}>
                                <div className="card-title-records">
                                    <h3><Activity size={20} color="#1a4d3e" /> History Log</h3>
                                </div>
                                <div style={{ marginTop: '1.5rem' }}>
                                    <div className="activity-item">
                                        <div className="activity-content">
                                            <div>Account Activated</div>
                                            <span>{new Date(student.created_at).toLocaleString()}</span>
                                        </div>
                                    </div>
                                    {student.cohorts?.slice(0, 3).map((c: any) => (
                                        <div key={c.id} className="activity-item">
                                            <div className="activity-content">
                                                <div>Joined {c.name}</div>
                                                <span>{new Date(c.pivot?.created_at).toLocaleString()}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}

            {showDeactivateModal && (
                <div className="modal-overlay">
                    <div className="modal-box animate-fade-in-up">
                        <h3>Deactivate Access</h3>
                        <p style={{ color: '#64748b', fontWeight: 600, marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                            You are about to deactivate access for <strong>{student?.name}</strong>. Input a message explaining why (this will be sent to their email).
                        </p>
                        <textarea
                            placeholder="e.g. Your subscription has expired or you've completed the program curriculum..."
                            value={deactivateMessage}
                            onChange={(e) => setDeactivateMessage(e.target.value)}
                        />
                        <div className="modal-actions">
                            <button className="btn-cancel" onClick={() => {
                                setShowDeactivateModal(false);
                                setPendingCohortId(null);
                                setDeactivateMessage('');
                            }}>Cancel</button>
                            <button className="btn-confirm" onClick={confirmDeactivation}>Deactivate Access</button>
                        </div>
                    </div>
                </div>
            )}

            {viewingQuizResult && (
                <div className="modal-overlay" style={{ zIndex: 1100 }}>
                    <div className="modal-box animate-fade-in-up" style={{ maxWidth: '800px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', padding: 0 }}>
                        <div style={{ padding: '2rem 2.5rem', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', borderTopLeftRadius: '28px', borderTopRightRadius: '28px' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.4rem' }}>Evaluation Intelligence Analysis</h3>
                                <p style={{ margin: '4px 0 0 0', color: '#64748b', fontWeight: 700, fontSize: '0.9rem' }}>
                                    {viewingQuizResult.title} • Score: <span style={{ color: viewingQuizResult.pivot.score >= (viewingQuizResult.quiz_data?.pass_mark || 80) ? '#10b981' : '#ef4444' }}>{viewingQuizResult.pivot.score}%</span>
                                </p>
                            </div>
                            <button onClick={() => setViewingQuizResult(null)} style={{ background: 'white', border: '1.5px solid #e2e8f0', width: '40px', height: '40px', borderRadius: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <X size={20} />
                            </button>
                        </div>
                        
                        <div style={{ flex: 1, overflowY: 'auto', padding: '2.5rem' }}>
                            {viewingQuizResult.quiz_data?.questions?.map((q: any, idx: number) => {
                                const studentAnswer = viewingQuizResult.pivot.answers[idx];
                                const isCorrect = studentAnswer === q.correct_answer;
                                
                                return (
                                    <div key={idx} style={{ marginBottom: '2rem', padding: '1.5rem', borderRadius: '20px', border: `1.5px solid ${isCorrect ? '#f0fdf4' : '#fef2f2'}`, background: isCorrect ? '#fcfdfe' : '#fffbff' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                                            <span style={{ fontSize: '0.75rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8' }}>Question {idx + 1}</span>
                                            <span style={{ fontSize: '0.75rem', fontWeight: 900, color: isCorrect ? '#10b981' : '#ef4444', background: isCorrect ? '#f0fdf4' : '#fef2f2', padding: '4px 10px', borderRadius: '8px' }}>
                                                {isCorrect ? 'VALIDATED' : 'ERRONEOUS'}
                                            </span>
                                        </div>
                                        <h4 style={{ margin: '0 0 1.5rem 0', fontWeight: 850, color: '#0f172a', lineHeight: 1.4 }}>{q.question}</h4>
                                        <div style={{ display: 'grid', gap: '0.75rem' }}>
                                            {q.options.map((opt: string, oIdx: number) => {
                                                const isStudentPick = studentAnswer === oIdx;
                                                const isRightAnswer = q.correct_answer === oIdx;
                                                
                                                return (
                                                    <div 
                                                        key={oIdx} 
                                                        style={{ 
                                                            padding: '1rem', 
                                                            borderRadius: '12px', 
                                                            background: isRightAnswer ? '#f0fdf4' : isStudentPick ? '#fef2f2' : 'white',
                                                            border: `1.2px solid ${isRightAnswer ? '#10b98140' : isStudentPick ? '#ef444440' : '#f1f5f9'}`,
                                                            color: isRightAnswer ? '#166534' : isStudentPick ? '#991b1b' : '#334155',
                                                            fontWeight: (isStudentPick || isRightAnswer) ? 800 : 500,
                                                            fontSize: '0.9rem',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: '12px'
                                                        }}
                                                    >
                                                        <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: '2px solid currentColor', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                            {(isStudentPick || isRightAnswer) && <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'currentColor' }}></div>}
                                                        </div>
                                                        {opt}
                                                        {isRightAnswer && <CheckCircle2 size={16} style={{ marginLeft: 'auto' }} />}
                                                        {!isCorrect && isStudentPick && <X size={16} style={{ marginLeft: 'auto' }} />}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        
                        <div style={{ padding: '1.5rem 2.5rem', borderTop: '1px solid #f1f5f9', background: '#f8fafc', display: 'flex', justifyContent: 'flex-end', borderBottomLeftRadius: '28px', borderBottomRightRadius: '28px' }}>
                            <button onClick={() => setViewingQuizResult(null)} className="btn-confirm" style={{ background: '#0f172a' }}>Close Analysis</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
