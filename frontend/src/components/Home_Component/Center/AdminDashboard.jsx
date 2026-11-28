import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Database, Disc3, Globe2, HardDrive, Headphones, ListMusic, Music2, RefreshCw, Search, ShieldCheck, Users, Server, Clock3 } from 'lucide-react';
import styles from './AdminDashboard.module.css';
import { getAdminContent, getAdminDiscoverySettings, getAdminOverview, getAdminUsers, saveAdminDiscoverySettings, setAdminContentVisibility, setUserRole } from '../../../api/admin';
import { usePreferences } from '../../../context/PreferencesContext';
import { getModerationReports, reviewModerationReport } from '../../../api/moderation';
import Tooltip from '../../UI/Tooltip/Tooltip';

const AdminDashboard = ({ onActionComplete, isSuperAdmin, moderationOnly = false }) => {
    const { t, language } = usePreferences();
    const today = new Date();
    const toLocalInput = value => {
        const date = new Date(value);
        date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
        return date.toISOString().slice(0, 16);
    };
    const [range, setRange] = useState({ from: toLocalInput(new Date(today.getTime() - 29 * 86400000)), to: toLocalInput(today) });
    const [overview, setOverview] = useState(null);
    const [users, setUsers] = useState([]);
    const [reports, setReports] = useState([]);
    const [reportReasons, setReportReasons] = useState({});
    const [content, setContent] = useState({ songs: [], albums: [], playlists: [] });
    const [tab, setTab] = useState(moderationOnly ? 'moderation' : 'overview');
    const [query, setQuery] = useState('');
    const [contentFilters, setContentFilters] = useState({ q: '', artist: '', minDuration: '', maxDuration: '', minViews: '', from: '', sort: 'newest' });
    const [loading, setLoading] = useState(true);
    const [pullDistance, setPullDistance] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    const [discoverySettings, setDiscoverySettings] = useState({ featuredType: '', featuredId: '', showLibraries: true, showPopularSongs: true, itemLimit: 12 });
    const pullStartRef = useRef(null);
    const pullRef = useRef(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            if (moderationOnly) {
                setReports(await getModerationReports('open'));
                return;
            }
            const from = new Date(range.from);
            const to = new Date(range.to);
            setOverview(await getAdminOverview({ from: from.toISOString(), to: to.toISOString() }));
            if (tab === 'users') setUsers(await getAdminUsers(query));
            if (tab === 'moderation') setReports(await getModerationReports('open'));
            if (tab === 'content' || tab === 'discovery') setContent(await getAdminContent(tab === 'content' ? contentFilters : {}));
            if (tab === 'discovery') {
                const saved = await getAdminDiscoverySettings();
                setDiscoverySettings({ featuredType: saved.featured_type || '', featuredId: saved.featured_id || '', showLibraries: saved.show_libraries, showPopularSongs: saved.show_popular_songs, itemLimit: saved.item_limit });
            }
        } catch (error) {
            onActionComplete?.(t(error.response?.data?.message || 'Không tải được dữ liệu quản trị.'), 'error');
        } finally {
            setLoading(false);
        }
    }, [range, tab, query, contentFilters, onActionComplete, t, moderationOnly]);

    useEffect(() => { load(); }, [tab]);

    const searchUsers = async event => {
        event.preventDefault();
        try { setUsers(await getAdminUsers(query)); }
        catch { onActionComplete?.(t('Không thể tìm user.'), 'error'); }
    };

    const changeVisibility = async (type, item) => {
        try {
            await setAdminContentVisibility(type, item.id, !item.is_public);
            await load();
            onActionComplete?.(t('Cập nhật trạng thái nội dung'));
        } catch (error) { onActionComplete?.(t(error.response?.data?.message || 'Không thể cập nhật nội dung.'), 'error'); }
    };

    const changeRole = async (user, role) => {
        try {
            await setUserRole(user.id, role);
            await load();
            onActionComplete?.(t('Đã cập nhật role'));
        } catch (error) { onActionComplete?.(t(error.response?.data?.message || 'Không thể cập nhật role.'), 'error'); }
    };

    const saveDiscovery = async () => {
        try {
            await saveAdminDiscoverySettings({ ...discoverySettings, featuredType: discoverySettings.featuredType || null, featuredId: discoverySettings.featuredId || null, itemLimit: Number(discoverySettings.itemLimit) });
            onActionComplete?.(t('Đã cập nhật nội dung Khám phá'));
        } catch (error) { onActionComplete?.(t(error.response?.data?.message || 'Không thể lưu cấu hình Khám phá.'), 'error'); }
    };

    const reviewReport = async (report, decision) => {
        const reason = (reportReasons[report.id] || '').trim();
        if (reason.length < 5) { onActionComplete?.(t('Vui lòng ghi lý do tối thiểu 5 ký tự.'), 'error'); return; }
        try {
            await reviewModerationReport(report.id, { decision, reason });
            setReports(rows => rows.filter(row => row.id !== report.id));
            onActionComplete?.(t('Đã xử lý báo cáo và ghi nhật ký kiểm duyệt'));
        } catch (error) { onActionComplete?.(t(error.response?.data?.message || 'Không thể xử lý báo cáo.'), 'error'); }
    };

    const totals = overview?.totals || {};
    const cards = [
        { label: 'Người dùng', value: totals.users, delta: totals.newUsers, icon: Users, tone: 'cyan' },
        { label: 'Bài hát', value: totals.songs, delta: totals.newSongs, icon: Music2, tone: 'violet' },
        { label: 'Album', value: totals.albums, delta: totals.newAlbums, icon: Disc3, tone: 'blue' },
        { label: 'Playlist', value: totals.playlists, delta: totals.newPlaylists, icon: ListMusic, tone: 'amber' },
        { label: 'Lượt nghe', value: Number(totals.totalViews || 0).toLocaleString(), delta: null, icon: Headphones, tone: 'green' },
        { label: 'Lỗi phát nhạc', value: totals.playbackFailures || 0, delta: null, icon: Activity, tone: 'red' },
        { label: 'Lỗi tải lên', value: totals.uploadFailures || 0, delta: null, icon: HardDrive, tone: 'amber' },
    ];
    const bytes = value => {
        if (value == null) return '—';
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let amount = Number(value), index = 0;
        while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index += 1; }
        return `${amount.toFixed(index ? 1 : 0)} ${units[index]}`;
    };
    const date = value => value ? new Date(value).toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
    const number = value => Number(value || 0).toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US');
    const pullStart = event => {
        const scroller = event.currentTarget.closest('[data-admin-scroll]');
        if (scroller && scroller.scrollTop <= 0) pullStartRef.current = event.touches?.[0]?.clientY ?? event.clientY;
    };
    const pullMove = event => {
        if (pullStartRef.current === null) return;
        const y = event.touches?.[0]?.clientY ?? event.clientY;
        const distance = Math.max(0, Math.min((y - pullStartRef.current) * .55, 72));
        pullRef.current = distance;
        setPullDistance(distance);
    };
    const pullEnd = async () => {
        if (pullStartRef.current === null) return;
        const shouldRefresh = (pullRef.current || 0) >= 42;
        pullStartRef.current = null;
        pullRef.current = 0;
        setPullDistance(0);
        if (shouldRefresh) { setRefreshing(true); await load(); setRefreshing(false); }
    };
    const linePoints = values => {
        if (!values?.length) return '';
        const numbers = values.map(Number), min = Math.min(...numbers), max = Math.max(...numbers), span = max - min || 1;
        return numbers.map((value, index) => `${numbers.length === 1 ? 100 : index * 200 / (numbers.length - 1)},${44 - (value - min) * 36 / span}`).join(' ');
    };
    const applyRange = () => load();
    const performance = overview?.performanceHistory || [];
    const memoryPercent = overview?.server?.memoryTotalBytes ? Number((overview.server.memoryUsedBytes * 100 / overview.server.memoryTotalBytes).toFixed(1)) : null;
    const tabItems = moderationOnly ? [['moderation', 'Kiểm duyệt']] : [['overview', 'Tổng quan'], ['users', 'Người dùng'], ['content', 'Nội dung'], ['moderation', 'Kiểm duyệt'], ['discovery', 'Khám phá'], ['services', 'Tích hợp']];

    return <main className={styles.page} onTouchStart={pullStart} onTouchMove={pullMove} onTouchEnd={pullEnd} onTouchCancel={pullEnd} onMouseDown={pullStart} onMouseMove={pullMove} onMouseUp={pullEnd} onMouseLeave={pullEnd}>
        {(pullDistance > 0 || refreshing) && <div className={styles.pullIndicator} style={{ height: refreshing ? 36 : pullDistance }}><RefreshCw size={17} className={refreshing ? styles.spin : ''} /></div>}
        <header className={styles.header}>
            <div className={styles.titleBlock}><span className={styles.eyebrow}>{moderationOnly ? t('CỘNG ĐỒNG · KIỂM DUYỆT') : 'MUSI · ADMINISTRATION'}</span><h1>{moderationOnly ? t('Kiểm duyệt') : t('Dashboard')}</h1>{!moderationOnly && <p>{t('Cập nhật lần cuối:')} {date(overview?.generatedAt)}</p>}</div>
            {!moderationOnly && <div className={styles.headerTools}>
                <label>{t('Từ ngày giờ')}<input type="datetime-local" value={range.from} onChange={event => setRange(value => ({ ...value, from: event.target.value }))} /></label>
                <label>{t('Đến ngày giờ')}<input type="datetime-local" value={range.to} onChange={event => setRange(value => ({ ...value, to: event.target.value }))} /></label>
                <button className={styles.applyRange} onClick={applyRange}>{t('Áp dụng')}</button>
                <Tooltip text={t('Làm mới')}><button className={styles.refresh} onClick={load} aria-label={t('Làm mới')}><RefreshCw size={17} /></button></Tooltip>
            </div>}
        </header>

        <nav className={styles.tabs} aria-label={t('Khu vực quản trị')}>
            {tabItems.map(([key, label]) => <button key={key} className={tab === key ? styles.active : ''} onClick={() => setTab(key)}>{t(label)}</button>)}
        </nav>

        {loading ? <div className={styles.loading} role="status"><Activity className={styles.spin} /><span>{t('Đang tải dữ liệu...')}</span></div> : <>
            {tab === 'overview' && overview && <>
                <section className={styles.metrics} aria-label={t('Tổng quan')}>
                    {cards.map(({ label, value, delta, icon: Icon, tone }) => <article className={styles.metricCard} key={label}>
                        <div className={`${styles.metricIcon} ${styles[tone]}`}><Icon size={17} /></div>
                        <div className={styles.metricText}><span>{t(label)}</span><strong>{value ?? 0}</strong><small>{delta == null ? t('Tổng lũy kế') : `+${number(delta)} ${t('trong kỳ')}`}</small></div>
                    </article>)}
                </section>

                <section className={styles.panel}>
                    <div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Theo dõi hệ thống')}</span><h2>{t('Lịch sử tài nguyên & hiệu năng')}</h2></div><span className={styles.panelMeta}>{performance.length} {t('bản ghi')} · {date(overview.period?.from)} — {date(overview.period?.to)}</span></div>
                    <div className={styles.performanceGrid}>
                        {[
                            { label: 'CPU', values: performance.map(item => item.cpu_percent || 0), current: `${overview.server?.cpuLoadPercent ?? '—'}%`, color: '#006F8B' },
                            { label: 'RAM', values: performance.map(item => Number(item.memory_used_bytes) * 100 / Math.max(1, Number(item.memory_total_bytes))), current: `${memoryPercent ?? '—'}%`, color: '#9D72FF' },
                            { label: 'Database', values: performance.map(item => Number(item.database_size_bytes) / 1048576), current: bytes(overview.database?.sizeBytes), color: '#F1A65B' },
                            { label: 'Cache hit', values: performance.map(item => item.database_cache_hit_percent || 0), current: `${overview.database?.cacheHitPercent ?? '—'}%`, color: '#72D6A0' },
                        ].map(metric => <article className={styles.metricChart} key={metric.label}>
                            <div><span>{metric.label}</span><strong>{metric.current}</strong></div>
                            <svg viewBox="0 0 200 50" preserveAspectRatio="none" aria-label={`${metric.label} ${t('theo thời gian')}`}><polyline points={linePoints(metric.values)} fill="none" stroke={metric.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" /></svg>
                            <small>{performance.length ? date(performance.at(-1).createdAt) : t('Chưa có lịch sử')}</small>
                        </article>)}
                    </div>
                    <div className={styles.snapshotLogs}>{performance.slice(-8).reverse().map(item => <div className={styles.snapshotRow} key={item.id}>
                        <strong>{date(item.createdAt)}</strong><span>CPU {item.cpu_percent == null ? '—' : `${item.cpu_percent}%`} · RAM {bytes(item.memory_used_bytes)} / {bytes(item.memory_total_bytes)} · DB {bytes(item.database_size_bytes)} · Cache {item.database_cache_hit_percent == null ? '—' : `${item.database_cache_hit_percent}%`}</span>
                    </div>)}</div>
                </section>

                <div className={styles.columns}>
                    <section className={styles.panel}>
                        <div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Nội dung')}</span><h2>{t('Cơ cấu tài nguyên')}</h2></div></div>
                        {(() => {
                            const values = [Number(totals.songs || 0), Number(totals.albums || 0), Number(totals.playlists || 0)];
                            const sum = values.reduce((total, value) => total + value, 0);
                            const first = sum ? values[0] * 100 / sum : 0;
                            const second = sum ? (values[0] + values[1]) * 100 / sum : 0;
                            const pie = { background: sum ? `conic-gradient(#A768FF 0 ${first}%, #006F8B ${first}% ${second}%, #F1A65B ${second}% 100%)` : 'conic-gradient(#777 0 100%)' };
                            return <div className={styles.pieLayout}>
                                <div className={styles.pie} style={pie}><div><strong>{number(sum)}</strong><small>{t('tài nguyên')}</small></div></div>
                                <div className={styles.legend}>
                                    {[[t('Bài hát'), values[0], styles.songColor], [t('Album'), values[1], styles.albumColor], [t('Playlist'), values[2], styles.playlistColor]].map(([label, value, color]) => <div key={label}><i className={color} /><span>{label}</span><strong>{number(value)}</strong></div>)}
                                    <small>{date(overview.period?.from)} — {date(overview.period?.to)}</small>
                                </div>
                            </div>;
                        })()}
                    </section>
                    <section className={styles.panel}>
                        <div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Trạng thái')}</span><h2>{t('Tài nguyên & hiệu năng')}</h2></div></div>
                        <div className={styles.resource}><HardDrive /><div><strong>PostgreSQL</strong><small>{t('Dung lượng hiện tại')}: {bytes(overview.database?.sizeBytes)}</small><small>Cache hit: {overview.database?.cacheHitPercent == null ? '—' : `${overview.database.cacheHitPercent}%`} · Commit: {number(overview.database?.commits)}</small><em className={styles.okStatus}>● {t('Hoạt động')}</em></div></div>
                        <div className={styles.resource}><Server /><div><strong>{t('Máy chủ API')}</strong><small>CPU: {overview.server?.cpuLoadPercent == null ? '—' : `${overview.server.cpuLoadPercent}%`} · {overview.server?.cpuCores || 0} {t('cores')}</small><small>RAM: {bytes(overview.server?.memoryUsedBytes)} / {bytes(overview.server?.memoryTotalBytes)} · {memoryPercent ?? '—'}%</small><small>{t('Uptime tiến trình')}: {Math.floor((overview.server?.processUptimeSeconds || 0) / 3600)} {t('giờ')} · {overview.server?.platform}</small><em className={styles.okStatus}>● {t('Đang chạy')}</em></div></div>
                        <div className={styles.resource}><Clock3 /><div><strong>{t('Kỳ thống kê')}</strong><small>{date(overview.period?.from)} — {date(overview.period?.to)}</small></div></div>
                    </section>
                </div>

                <div className={styles.columns}>
                    <section className={styles.panel}><div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Tài khoản')}</span><h2>{t('User mới nhất')}</h2></div></div>
                        {(overview.latestUsers || []).length ? overview.latestUsers.map(user => <div className={styles.row} key={user.id}><div><strong>{user.username || t('Chưa đặt tên')}</strong><small>{user.email} · {date(user.createdAt)}</small></div><span className={styles.badge}>{user.role}</span></div>) : <p className={styles.emptyState}>{t('Không có dữ liệu trong khoảng đã chọn.')}</p>}
                    </section>
                    <section className={styles.panel}><div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Danh mục')}</span><h2>{t('Bài hát mới nhất')}</h2></div></div>
                        {(overview.latestSongs || []).length ? overview.latestSongs.map(song => <div className={styles.row} key={song.id}><div><strong>{song.title}</strong><small>{song.artist || t('Chưa rõ nghệ sĩ')} · {number(song.total_views)} {t('lượt nghe')} · {date(song.createdAt)}</small></div><span className={`${styles.badge} ${song.is_public ? styles.public : styles.private}`}>{t(song.is_public ? 'Công khai' : 'Riêng tư')}</span></div>) : <p className={styles.emptyState}>{t('Không có dữ liệu trong khoảng đã chọn.')}</p>}
                    </section>
                </div>

                <section className={styles.panel}><div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Nhật ký')}</span><h2>{t('Nhật ký thao tác quản trị')}</h2></div></div>
                    {(overview.auditLogs || []).length === 0 ? <p className={styles.emptyState}>{t('Chưa ghi nhận thao tác quản trị.')}</p> : overview.auditLogs.map(log => <div className={styles.row} key={log.id}><div><strong>{log.action}</strong><small>{log.target_type} · {log.target_id} · {date(log.createdAt)} · Admin ID: {log.actor_id}</small></div><span className={styles.badge}>{JSON.stringify(log.details || {})}</span></div>)}
                </section>
            </>}

            {tab === 'users' && <section className={styles.panel}>
                <div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Quản lý')}</span><h2>{t('Người dùng')}</h2></div></div>
                <form className={styles.search} onSubmit={searchUsers}><Search size={17} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder={t('Tìm tên hoặc email user')} /><button>{t('Tìm')}</button></form>
                {users.map(user => <div className={styles.row} key={user.id}><div><strong>{user.username || t('Chưa đặt tên')}</strong><small>{user.email}</small></div>{isSuperAdmin ? <select value={user.role} onChange={event => changeRole(user, event.target.value)}><option value="user">user</option><option value="member">member</option><option value="moderator">moderator</option><option value="admin">admin</option><option value="super_admin">super_admin</option></select> : <span className={styles.badge}>{user.role}</span>}</div>)}
                {!users.length && <p className={styles.emptyState}>{t('Không có dữ liệu trong khoảng đã chọn.')}</p>}
            </section>}

            {tab === 'content' && <section className={styles.panel}>
                <div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Quản lý')}</span><h2>{t('Kiểm soát hiển thị nội dung')}</h2></div></div>
                <div className={styles.contentFilters}>
                    <input value={contentFilters.q} onChange={event => setContentFilters(filters => ({ ...filters, q: event.target.value }))} placeholder={t('Tìm tên bài hát')} />
                    <input value={contentFilters.artist} onChange={event => setContentFilters(filters => ({ ...filters, artist: event.target.value }))} placeholder={t('Nghệ sĩ')} />
                    <input type="number" min="0" value={contentFilters.minDuration} onChange={event => setContentFilters(filters => ({ ...filters, minDuration: event.target.value }))} placeholder={t('Thời lượng từ (giây)')} />
                    <input type="number" min="0" value={contentFilters.maxDuration} onChange={event => setContentFilters(filters => ({ ...filters, maxDuration: event.target.value }))} placeholder={t('Đến (giây)')} />
                    <input type="number" min="0" value={contentFilters.minViews} onChange={event => setContentFilters(filters => ({ ...filters, minViews: event.target.value }))} placeholder={t('Lượt nghe tối thiểu')} />
                    <input type="date" value={contentFilters.from} onChange={event => setContentFilters(filters => ({ ...filters, from: event.target.value }))} aria-label={t('Tải lên từ ngày')} />
                    <select value={contentFilters.sort} onChange={event => setContentFilters(filters => ({ ...filters, sort: event.target.value }))}><option value="newest">{t('Mới tải lên')}</option><option value="views">{t('Lượt nghe cao nhất')}</option><option value="duration">{t('Thời lượng dài nhất')}</option></select>
                    <button onClick={() => load()}>{t('Áp dụng')}</button>
                </div>
                {[
                    ['song', 'Bài hát', content.songs], ['album', 'Album', content.albums], ['playlist', 'Playlist', content.playlists],
                ].flatMap(([type, label, items]) => items.map(item => <div className={styles.row} key={`${type}-${item.id}`}><div><strong>{item.title}</strong><small>{t(label)}{item.artist ? ` · ${item.artist}` : ''}{item.duration_seconds ? ` · ${Math.floor(item.duration_seconds / 60)}:${String(Math.floor(item.duration_seconds % 60)).padStart(2, '0')}` : ''}{item.total_views != null ? ` · ${number(item.total_views)} ${t('lượt nghe')}` : ''} · {date(item.createdAt)}</small></div><button className={`${styles.statusButton} ${item.is_public ? styles.public : styles.private}`} onClick={() => changeVisibility(type, item)}>{t(item.is_public ? 'Ẩn nội dung' : 'Hiện nội dung')}</button></div>))}
            </section>}

            {tab === 'moderation' && <section className={styles.panel}>
                <div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Cộng đồng')}</span><h2>{t('Báo cáo đang chờ xử lý')} · {reports.length}</h2></div><button className={styles.refresh} onClick={() => load()} aria-label={t('Làm mới')}><RefreshCw size={15}/></button></div>
                {!reports.length && <p className={styles.emptyState}>{t('Không có báo cáo đang chờ.')}</p>}
                {reports.map(report => <article className={styles.reportCard} key={report.id}>
                    <div className={styles.reportTop}><div><strong>{report.target?.title || t('Nội dung đã bị xóa')}</strong><small>{t(report.target_type)} · {t(report.category)} · {report.reporter?.username || report.reporter?.email} · {date(report.createdAt)}</small></div><span className={styles.badge}>{report.status}</span></div>
                    {report.description && <p className={styles.reportDescription}>{report.description}</p>}
                    <div className={styles.reportActions}><input value={reportReasons[report.id] || ''} maxLength={1200} onChange={event => setReportReasons(rows => ({ ...rows, [report.id]: event.target.value }))} placeholder={t('Lý do xử lý (bắt buộc)')} /><button onClick={() => reviewReport(report, 'hide')}>{t('Ẩn nội dung')}</button><button onClick={() => reviewReport(report, 'restore')}>{t('Khôi phục')}</button><button className={styles.dismissReport} onClick={() => reviewReport(report, 'dismiss')}>{t('Bỏ qua')}</button></div>
                </article>)}
            </section>}

            {tab === 'discovery' && <section className={`${styles.panel} ${styles.discoveryForm}`}>
                <div className={styles.panelHeading}><div><span className={styles.panelEyebrow}>{t('Trang chủ')}</span><h2>{t('Điều chỉnh nội dung trang Khám phá')}</h2></div></div>
                <p className={styles.caption}>{t('Chọn nội dung nổi bật, các khu vực hiển thị và số lượng mục lấy từ dữ liệu công khai.')}</p>
                <label className={styles.fieldLabel}>{t('Nội dung nổi bật')}</label>
                <div className={styles.discoverySelects}>
                    <select value={discoverySettings.featuredType} onChange={event => setDiscoverySettings(value => ({ ...value, featuredType: event.target.value, featuredId: '' }))}><option value="">{t('Tự động chọn nội dung mới')}</option><option value="playlist">{t('Playlist công khai')}</option><option value="album">{t('Album công khai')}</option></select>
                    <select value={discoverySettings.featuredId} disabled={!discoverySettings.featuredType} onChange={event => setDiscoverySettings(value => ({ ...value, featuredId: event.target.value }))}><option value="">{t('Chọn nội dung')}</option>{(discoverySettings.featuredType === 'album' ? content.albums : content.playlists).filter(item => item.is_public !== false).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
                </div>
                <label className={styles.checkRow}><input type="checkbox" checked={discoverySettings.showLibraries} onChange={event => setDiscoverySettings(value => ({ ...value, showLibraries: event.target.checked }))} />{t('Hiển thị khu vực Playlist & Album công khai')}</label>
                <label className={styles.checkRow}><input type="checkbox" checked={discoverySettings.showPopularSongs} onChange={event => setDiscoverySettings(value => ({ ...value, showPopularSongs: event.target.checked }))} />{t('Hiển thị khu vực bài hát phổ biến')}</label>
                <label className={styles.fieldLabel}>{t('Số mục tải cho mỗi khu vực (4–30)')}</label>
                <input className={styles.limitInput} type="number" min="4" max="30" value={discoverySettings.itemLimit} onChange={event => setDiscoverySettings(value => ({ ...value, itemLimit: event.target.value }))} />
                <button className={styles.saveDiscovery} onClick={saveDiscovery}>{t('Lưu cấu hình Khám phá')}</button>
            </section>}

            {tab === 'services' && <>
                <section className={styles.metrics}>{(overview?.integrations || []).map(service => <article className={styles.serviceCard} key={service.name}><div className={styles.metricIcon}><Database size={17} /></div><div className={styles.metricText}><span>{service.name}</span><strong className={service.configured ? styles.configured : styles.notConfigured}>{t(service.configured ? 'Đã cấu hình' : 'Chưa cấu hình')}</strong><small>{t(service.configured ? 'Cấu hình có trên backend' : 'Kiểm tra biến môi trường backend')}</small></div></article>)}</section>
                <div className={styles.note}><Globe2 size={17} />{t('Chỉ hiển thị trạng thái, không tiết lộ API key hoặc secret.')}</div>
            </>}
        </>}
        <footer className={styles.footer}><ShieldCheck size={15} />{t('Quyền quản trị được xác thực từ backend.')}</footer>
    </main>;
};

export default AdminDashboard;
