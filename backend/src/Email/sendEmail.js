const nodemailer = require('nodemailer');

const sendEmail = async (toEmail, subject, htmlContent) => {
    try {
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });

        const mailOption = {
            from: `"MUSI App Support" <${process.env.EMAIL_USER}>`,
            to: toEmail,
            subject: subject,
            html: htmlContent
        };

        const info = await transporter.sendMail(mailOption);
        console.log(`Đã gửi email tới ${toEmail} - MessageId: ${info.messageId}`);

    } catch (error) {
        console.error("Lỗi khi gửi email:", error);
        throw new Error('Không thể gửi email lúc này');
    }
};

module.exports = sendEmail;