const User = require('../User/user.model');

exports.requireAdmin = async (req, res, next) => {
    try {
        const user = await User.findByPk(req.user.id, { attributes: ['id', 'role'] });
        const bootstrapEmail = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
        if (user && bootstrapEmail) {
            const fullUser = await User.findByPk(req.user.id, { attributes: ['id', 'email', 'role'] });
            if (fullUser?.email?.toLowerCase() === bootstrapEmail && fullUser.role !== 'super_admin') {
                fullUser.role = 'super_admin';
                await fullUser.save();
                user.role = 'super_admin';
            }
        }
        if (!user || !['admin', 'super_admin'].includes(user.role)) {
            return res.status(403).json({ message: 'Bạn không có quyền truy cập khu vực quản trị.' });
        }
        req.admin = user;
        next();
    } catch (error) {
        console.error('Admin authorization failed:', error);
        res.status(500).json({ message: 'Không thể xác thực quyền quản trị.' });
    }
};
