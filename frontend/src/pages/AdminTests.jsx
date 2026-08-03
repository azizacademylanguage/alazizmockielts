import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import AdminLayout from '../components/AdminLayout';
import '../styles/adminTests.css';

export default function AdminTests() {
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const loadTests = useCallback(async (token) => {
    setLoading(true);
    try {
      const res = await api.get('/tests/admin/all', { headers: { Authorization: `Bearer ${token}` } });
      setTests(res.data);
    } catch (requestError) {
      if (requestError.response?.status === 401) navigate('/admin/login');
      else setError('Could not load mock tests.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      navigate('/admin/login');
      return;
    }
    loadTests(token);
  }, [loadTests, navigate]);

  async function toggleTest(test) {
    const token = localStorage.getItem('admin_token');
    const nextActive = !test.is_active;
    setSavingId(test.id);
    setError('');
    try {
      await api.patch(`/tests/admin/${test.id}/active`, { is_active: nextActive }, { headers: { Authorization: `Bearer ${token}` } });
      setTests((current) => current.map((item) => item.id === test.id ? { ...item, is_active: nextActive ? 1 : 0 } : item));
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not update the mock test.');
    } finally {
      setSavingId(null);
    }
  }

  const activeCount = tests.filter((test) => Boolean(test.is_active)).length;

  return (
    <AdminLayout title="Mock Tests" subtitle="Choose which tests students can receive from Browse Mock Tests.">
      <div className={`admin-tests-notice ${activeCount === 0 ? 'warning' : ''}`}>
        {activeCount === 0
          ? 'Both tests are disabled. Students cannot start a mock test.'
          : activeCount === 1
            ? 'One test is active. Students will always receive that test.'
            : 'Both tests are active. A random test is selected on every click.'}
      </div>
      {loading && <div className="admin-empty">Loading...</div>}
      {error && <div className="error-text">{error}</div>}
      <div className="admin-tests-grid">
        {tests.map((test) => {
          const active = Boolean(test.is_active);
          return (
            <article className={`admin-test-card ${active ? 'active' : 'disabled'}`} key={test.id}>
              <div className="admin-test-number">MOCK {test.test_number}</div>
              <h2>{test.title}</h2>
              <p>Listening, Reading and Writing · 40 questions per objective section</p>
              <div className="admin-test-card-footer">
                <span className={`admin-test-status ${active ? 'active' : 'disabled'}`}>{active ? 'Active' : 'Disabled'}</span>
                <button className={`admin-test-toggle ${active ? 'on' : 'off'}`} onClick={() => toggleTest(test)} disabled={savingId === test.id} aria-pressed={active}>
                  <span className="admin-test-toggle-knob" />
                  {savingId === test.id ? 'Saving...' : active ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </AdminLayout>
  );
}
