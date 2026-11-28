import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AdminDashboard from '../../components/Home_Component/Center/AdminDashboard';
import Toast from '../../components/UI/Toast/Toast';
import { verifyToken } from '../Auth/handleAuth';
import styles from './AdminPage.module.css';

const AdminPage = () => {
    const navigate = useNavigate();
    const [toast, setToast] = useState(null);
    const [isSuperAdmin, setIsSuperAdmin] = useState(false);
    React.useEffect(() => { verifyToken().then(data => setIsSuperAdmin(data?.user?.role === 'super_admin')).catch(() => {}); }, []);
    const showToast = (message, type = 'success') => setToast({ message, type, id: Date.now() });

    return <div className={styles.page}>
        <Toast toast={toast} onClose={() => setToast(null)} />
        <header className={styles.header}>
            <button type="button" onClick={() => navigate('/')} aria-label="Quay lại MUSI"><ArrowLeft size={19} /> MUSI</button>
        </header>
        <section className={styles.content}>
            <AdminDashboard onActionComplete={showToast} isSuperAdmin={isSuperAdmin} />
        </section>
    </div>;
};

export default AdminPage;
