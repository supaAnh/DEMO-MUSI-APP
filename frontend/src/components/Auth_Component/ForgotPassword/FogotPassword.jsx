import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail, MoveRight } from 'lucide-react';
import axiosInstants from '../../UI/AxiosInstance/axiosInstance';
import InputFromKeyboard from '../../UI/InputFromKeyboard/InputFromKeyboard';
import ButtonAuth from '../../UI/ButtonAuth/ButtonAuth';
import ErrorMessage from '../../UI/ErrorMessage/ErrorMessage';
import styles from './ForgotPassword.module.css';

const ForgotPassword = ({ onBack }) => {
    const [step, setStep] = useState('email');
    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [statusMessage, setStatusMessage] = useState('');

    const requestCode = async event => {
        event?.preventDefault();
        setErrorMessage('');
        setStatusMessage('');
        setIsLoading(true);
        try {
            const response = await axiosInstants.post('/api/auth/forgot-password', { email: email.trim() });
            setStatusMessage(response.data.message);
            setStep('reset');
        } catch (error) {
            setErrorMessage(error.response?.data?.error || 'Không thể gửi mã xác nhận. Vui lòng thử lại.');
        } finally {
            setIsLoading(false);
        }
    };

    const resetPassword = async event => {
        event.preventDefault();
        setErrorMessage('');
        if (!/^\d{6}$/.test(otp)) {
            setErrorMessage('Mã xác nhận gồm 6 chữ số.');
            return;
        }
        if (password.length < 8 || password.length > 128) {
            setErrorMessage('Mật khẩu cần có từ 8 đến 128 ký tự.');
            return;
        }
        if (password !== confirmPassword) {
            setErrorMessage('Mật khẩu xác nhận chưa khớp.');
            return;
        }

        setIsLoading(true);
        try {
            const response = await axiosInstants.post('/api/auth/reset-password', {
                email: email.trim(),
                otp,
                password,
            });
            setStatusMessage(response.data.message);
            setStep('success');
        } catch (error) {
            setErrorMessage(error.response?.data?.error || 'Không thể cập nhật mật khẩu. Vui lòng thử lại.');
        } finally {
            setIsLoading(false);
        }
    };

    const renderField = ({ icon: Icon, name, label, type, value, onChange, disabled, children }) => (
        <div className={styles.field} key={name}>
            <Icon className={styles.fieldIcon} size={18} aria-hidden="true" />
            <InputFromKeyboard
                id={`forgot-password-${name}`}
                type={type}
                className={styles.inputField}
                floatingLabel
                placeholder={label}
                value={value}
                onChange={onChange}
                disabled={disabled}
                autoComplete={name === 'email' ? 'email' : name === 'otp' ? 'one-time-code' : 'new-password'}
                maxLength={name === 'email' ? 254 : name === 'otp' ? 6 : 128}
                minLength={name === 'new-password' || name === 'confirm-password' ? 8 : undefined}
                required
            >
                {children}
            </InputFromKeyboard>
        </div>
    );

    return (
        <div className={styles.container}>
            {step === 'email' && <form onSubmit={requestCode}>
                <p className={styles.description}>Nhập email đã liên kết với tài khoản. Chúng tôi sẽ gửi mã xác nhận nếu email hợp lệ.</p>
                <div className={styles.fields}>
                    {renderField({ icon: Mail, name: 'email', label: 'Email của bạn', type: 'email', value: email, onChange: event => setEmail(event.target.value), disabled: isLoading })}
                </div>
                <ErrorMessage message={errorMessage} />
                <ButtonAuth className={styles.submit} variant="primary" type="submit" disabled={isLoading} iconRight={isLoading ? null : <MoveRight size={18} />}>
                    {isLoading ? 'Đang gửi mã...' : 'Gửi mã xác nhận'}
                </ButtonAuth>
            </form>}

            {step === 'reset' && <form onSubmit={resetPassword}>
                <p className={styles.description}>{statusMessage || `Nhập mã 6 chữ số đã gửi đến ${email}.`}</p>
                <div className={styles.fields}>
                    {renderField({ icon: Mail, name: 'otp', label: 'Mã xác nhận 6 chữ số', type: 'text', value: otp, onChange: event => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6)), disabled: isLoading })}
                    {renderField({ icon: Lock, name: 'new-password', label: 'Mật khẩu mới', type: showPassword ? 'text' : 'password', value: password, onChange: event => setPassword(event.target.value), disabled: isLoading, children: <button type="button" className={styles.passwordToggle} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button> })}
                    {renderField({ icon: Lock, name: 'confirm-password', label: 'Nhập lại mật khẩu mới', type: showConfirmPassword ? 'text' : 'password', value: confirmPassword, onChange: event => setConfirmPassword(event.target.value), disabled: isLoading, children: <button type="button" className={styles.passwordToggle} aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword(value => !value)}>{showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button> })}
                </div>
                <ErrorMessage message={errorMessage} />
                <div className={styles.actions}>
                    <button type="button" className={styles.resend} disabled={isLoading} onClick={requestCode}>Gửi lại mã</button>
                    <ButtonAuth className={styles.submit} variant="primary" type="submit" disabled={isLoading} iconRight={isLoading ? null : <MoveRight size={18} />}>
                        {isLoading ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
                    </ButtonAuth>
                </div>
            </form>}

            {step === 'success' && <div className={styles.success} role="status">
                <CheckCircle2 size={36} aria-hidden="true" />
                <p>{statusMessage}</p>
            </div>}

            <button type="button" className={styles.back} onClick={onBack}>
                <ArrowLeft size={17} aria-hidden="true" />
                <span>Quay lại đăng nhập</span>
            </button>
        </div>
    );
};

export default ForgotPassword;
