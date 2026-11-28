const jwt = require('jsonwebtoken');

exports.verifyToken = (req, res, next) => {
    try {
        const token = req.cookies.access_token;

        if(!token) {
            return res.status(401).json({ error: 'Token khong hop le' });
        }

        const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
        req.user = decoded;
        next();

    } catch (error) {
        if(error.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!' });
        }
        return res.status(403).json({ error: 'Token khong hop le' });
    }
};