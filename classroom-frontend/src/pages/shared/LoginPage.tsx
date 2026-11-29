import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { ShieldCheck, Mail, Lock, Eye, EyeOff, Loader2, Zap, BarChart3, User, ArrowLeft, KeyRound } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, register, verifyOtp, googleLogin } = useAuthStore();

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'otp'>('login');
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  useEffect(() => {
    const initGoogle = () => {
      if (typeof window !== 'undefined' && (window as any).google) {
        try {
          const googleClientId =
            import.meta.env.VITE_GOOGLE_CLIENT_ID ||
            '651559678467-pqk2meeq2fu666nj79nqobifpd270mkl.apps.googleusercontent.com';
          (window as any).google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleGoogleCredentialResponse,
          });
          
          const buttonDiv = document.getElementById('google-signin-btn');
          if (buttonDiv) {
            (window as any).google.accounts.id.renderButton(buttonDiv, {
              theme: 'outline',
              size: 'large',
              width: 380,
              text: 'signin_with',
            });
          }
        } catch (error) {
          console.error('Google script init failed:', error);
        }
      } else {
        setTimeout(initGoogle, 100);
      }
    };

    initGoogle();
  }, [authMode]);

  const handleGoogleCredentialResponse = async (response: any) => {
    setIsLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await googleLogin(response.credential);
      if (res && res.status === 'verification_required') {
        setEmail(res.email);
        setAuthMode('otp');
        setCountdown(60);
        setSuccessMessage('Tài khoản mới: Vui lòng xác thực OTP qua Gmail của bạn.');
      } else {
        handleRedirect();
      }
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.response?.data?.message || 'Xác thực qua Google thất bại.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRedirect = () => {
    const currentRole = useAuthStore.getState().role;
    if (currentRole === 'ADMIN') {
      navigate('/admin');
    } else if (currentRole === 'TEACHER') {
      navigate('/teacher');
    } else {
      navigate('/');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (authMode === 'login') {
      if (!email || !password) {
        setErrorMessage('Vui lòng điền đầy đủ Email và Mật khẩu.');
        return;
      }
      setIsLoading(true);
      try {
        await login(email, password);
        handleRedirect();
      } catch (err: any) {
        console.error(err);
        setErrorMessage(err.response?.data?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
      } finally {
        setIsLoading(false);
      }
    } 
    
    else if (authMode === 'register') {
      if (!name || !email || !password) {
        setErrorMessage('Vui lòng điền đầy đủ thông tin đăng ký.');
        return;
      }
      setIsLoading(true);
      try {
        await register(name, email, password);
        setAuthMode('otp');
        setCountdown(60);
        setSuccessMessage('Mã xác thực OTP đã được gửi về Email của bạn.');
      } catch (err: any) {
        console.error(err);
        setErrorMessage(err.response?.data?.message || 'Đăng ký thất bại. Email có thể đã tồn tại.');
      } finally {
        setIsLoading(false);
      }
    } 
    
    else if (authMode === 'otp') {
      if (!otp || otp.length !== 6) {
        setErrorMessage('Mã OTP hợp lệ phải gồm 6 chữ số.');
        return;
      }
      setIsLoading(true);
      try {
        await verifyOtp(email, otp);
        setSuccessMessage('Đăng ký tài khoản thành công!');
        setTimeout(() => handleRedirect(), 1000);
      } catch (err: any) {
        console.error(err);
        setErrorMessage(err.response?.data?.message || 'Mã xác thực không chính xác hoặc hết hạn.');
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0) return;
    setIsLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await register(name || 'Người dùng', email, password || 'GoogleAuthUserPending');
      setCountdown(60);
      setSuccessMessage('Mã xác thực OTP mới đã được gửi về Email của bạn.');
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Không thể gửi lại mã OTP. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 font-sans overflow-hidden bg-white">
      <style>{`
        body {
          background-color: #ffffff !important;
          background-image: none !important;
        }

        .bright-theme-bg {
          background: linear-gradient(160deg, #f7f3eb 0%, #faedf5 35%, #e8f0fe 70%, #e9f7ee 100%) !important;
        }

        .light-glass-card {
          background: rgba(253, 251, 246, 0.9) !important;
          backdrop-filter: blur(24px) saturate(200%) !important;
          -webkit-backdrop-filter: blur(24px) saturate(200%) !important;
          border: 1px solid rgba(253, 251, 246, 0.95) !important;
          box-shadow: 0 15px 35px rgba(0, 0, 0, 0.08) !important;
        }

        .grid-bg-left {
          background-image: radial-gradient(rgba(249, 115, 22, 0.04) 1.5px, transparent 1.5px);
          background-size: 24px 24px;
        }
      `}</style>

      <div className="hidden lg:flex flex-col justify-between pt-5 pb-8 px-8 xl:pt-6 xl:pb-12 xl:px-12 bg-white border-r border-stone-200/50 relative grid-bg-left animate-fade-in">
        <div
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 select-none active:scale-95 transition-transform cursor-pointer w-fit"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center text-white shadow-md shadow-orange-500/25">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
              <polygon points="10,2 18,7 18,13 10,18 2,13 2,7" fill="white" opacity=".9" />
              <polygon points="10,5 15,8 15,12 10,15 5,12 5,8" fill="#f97316" />
            </svg>
          </div>
          <span className="font-sans font-black text-lg tracking-wider text-stone-900">
            Code<span className="text-orange-600 font-medium">Adapt</span>
          </span>
        </div>

        <div className="mt-2 mb-auto pb-4 space-y-4">
          <div className="space-y-3">
            <h2 className="text-3xl xl:text-4xl font-black text-stone-900 leading-[1.25] tracking-tight">
              Đấu Trường <br />
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-orange-500 via-red-500 to-purple-600 font-black">
                Lập Trình Trực Tuyến
              </span>
            </h2>
            <p className="text-stone-600 text-sm xl:text-base font-semibold leading-relaxed max-w-md">
              Hệ thống ôn luyện, tổ chức kỳ thi và quản lý thông minh với CodeAdapt
            </p>
          </div>

          <div className="flex justify-center items-center select-none pointer-events-none pt-2">
            <img
              src="/login_artwork.png?v=4"
              alt="Arena Programming Competition"
              className="w-full max-w-[420px] h-auto object-contain"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-6">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h4 className="font-extrabold text-sm text-stone-900 tracking-tight">Bảo mật</h4>
            <p className="text-xs text-stone-700 font-semibold leading-snug">Chống gian lận AI</p>
          </div>

          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-sm">
              <Zap className="w-5 h-5" />
            </div>
            <h4 className="font-extrabold text-sm text-stone-900 tracking-tight">Chấm siêu tốc</h4>
            <p className="text-xs text-stone-700 font-semibold leading-snug">Trả kết quả dưới 1s</p>
          </div>

          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shadow-sm">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h4 className="font-extrabold text-sm text-stone-900 tracking-tight">Thống kê</h4>
            <p className="text-xs text-stone-700 font-semibold leading-snug">Báo cáo trực quan</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-center items-center p-4 lg:p-6 xl:p-8 bright-theme-bg border-l border-stone-200/40 relative grid-bg-left min-h-screen">
        <div className="hidden lg:block h-2 lg:h-3 flex-shrink-0" />

        <div className="lg:hidden flex flex-col items-center mb-6 text-center">
          <div className="w-10 h-10 rounded-lg bg-orange-50/80 border border-orange-100 flex items-center justify-center text-orange-600 mb-2 shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-black bg-clip-text text-transparent bg-gradient-to-r from-orange-500 via-red-500 to-purple-600 tracking-wide">
            CODEADAPT SYSTEM
          </h1>
        </div>

        <div className="w-full max-w-[400px] light-glass-card rounded-2xl p-5 sm:p-6 relative overflow-hidden transition-all duration-300">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-orange-500 via-red-500 to-purple-500 rounded-t-2xl" />

          <div className="flex flex-col items-center mb-4">
            <div className="w-10 h-10 rounded-lg bg-orange-50/80 border border-orange-100 flex items-center justify-center text-orange-600 mb-1.5 shadow-sm">
              {authMode === 'otp' ? (
                <KeyRound className="w-5 h-5 text-orange-600" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-orange-600" />
              )}
            </div>
            <h1 className="text-2xl font-black bg-clip-text text-transparent bg-gradient-to-r from-orange-500 via-red-500 to-purple-600 tracking-tight" style={{ paddingTop: '4px' }}>
              {authMode === 'login' && 'CỔNG ĐĂNG NHẬP'}
              {authMode === 'register' && 'CỔNG ĐĂNG KÝ'}
              {authMode === 'otp' && 'XÁC THỰC EMAIL'}
            </h1>
            {authMode === 'otp' && (
              <p className="text-stone-600 text-sm font-semibold mt-1.5 text-center leading-relaxed max-w-[320px]">
                Nhập mã kích hoạt gồm 6 chữ số đã gửi tới email {email}
              </p>
            )}
          </div>

          {errorMessage && (
            <div className="mb-3.5 p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs text-center font-bold">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div className="mb-3.5 p-2.5 bg-emerald-50 border border-emerald-250 rounded-xl text-emerald-700 text-xs text-center font-bold">
              {successMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {authMode === 'register' && (
              <div className="space-y-1">
                <label className="text-stone-800 text-xs font-bold">Họ và tên</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-stone-400">
                    <User className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="Nguyễn Văn A"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-[#fcfaf6]/90 border border-stone-300 focus:border-orange-500 focus:bg-[#fdfcf9] focus:ring-4 focus:ring-orange-500/10 rounded-xl outline-none text-stone-900 transition-all text-xs font-medium shadow-inner"
                  />
                </div>
              </div>
            )}

            {authMode !== 'otp' && (
              <div className="space-y-1">
                <label className="text-stone-800 text-xs font-bold">Địa chỉ Email</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-stone-400">
                    <Mail className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="email"
                    required
                    placeholder="student@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-[#fcfaf6]/90 border border-stone-300 focus:border-orange-500 focus:bg-[#fdfcf9] focus:ring-4 focus:ring-orange-500/10 rounded-xl outline-none text-stone-900 transition-all text-xs font-medium shadow-inner"
                  />
                </div>
              </div>
            )}

            {authMode !== 'otp' && (
              <div className="space-y-1">
                <label className="text-stone-800 text-xs font-bold">Mật khẩu</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-stone-400">
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-9 py-2 bg-[#fcfaf6]/90 border border-stone-300 focus:border-orange-500 focus:bg-[#fdfcf9] focus:ring-4 focus:ring-orange-500/10 rounded-xl outline-none text-stone-900 transition-all text-xs font-medium shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-stone-400 hover:text-stone-600 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            {authMode === 'otp' && (
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="text-stone-800 text-xs font-bold">Mã xác thực OTP</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full text-center py-2 bg-[#fcfaf6]/90 border border-stone-355 focus:border-orange-500 focus:bg-[#fdfcf9] focus:ring-4 focus:ring-orange-500/10 rounded-xl outline-none text-stone-900 transition-all text-lg font-mono tracking-[0.4em] font-extrabold shadow-inner"
                  />
                </div>
                
                <div className="flex justify-between items-center text-[11px] pt-0.5">
                  <span className="text-stone-500 font-semibold">Không nhận được mã?</span>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={countdown > 0 || isLoading}
                    className="text-orange-600 font-extrabold hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                  >
                    {countdown > 0 ? `Gửi lại mã sau ${countdown}s` : 'Gửi lại mã OTP'}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 mt-1.5 bg-gradient-to-r from-orange-500 to-red-600 hover:opacity-95 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-orange-500/10 hover:shadow-orange-500/20 transition-all uppercase tracking-wider"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
              ) : authMode === 'login' ? (
                'Đăng nhập'
              ) : authMode === 'register' ? (
                'Đăng ký tài khoản'
              ) : (
                'Kích hoạt tài khoản'
              )}
            </button>
          </form>

          {authMode !== 'otp' && (
            <div className="mt-3.5 space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex-1 h-[1px] bg-stone-200" />
                <span className="text-[9px] text-stone-400 font-bold uppercase tracking-wider">Hoặc</span>
                <div className="flex-1 h-[1px] bg-stone-200" />
              </div>
              <div className="flex justify-center">
                <div id="google-signin-btn" className="w-full flex justify-center max-w-full" style={{ height: '40px' }}></div>
              </div>
            </div>
          )}

          <div className="mt-4 text-center text-xs text-stone-500">
            {authMode === 'login' && (
              <p>
                Chưa có tài khoản?{' '}
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setErrorMessage(''); setSuccessMessage(''); }}
                  className="text-orange-600 font-extrabold hover:underline cursor-pointer"
                >
                  Đăng ký ngay
                </button>
              </p>
            )}
            {authMode === 'register' && (
              <p>
                Đã có tài khoản?{' '}
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setErrorMessage(''); setSuccessMessage(''); }}
                  className="text-orange-600 font-extrabold hover:underline cursor-pointer"
                >
                  Đăng nhập ngay
                </button>
              </p>
            )}
            {authMode === 'otp' && (
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setErrorMessage(''); setSuccessMessage(''); }}
                className="flex items-center gap-1 mx-auto text-stone-500 hover:text-orange-600 font-bold hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Quay lại màn hình Đăng ký
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 text-center relative z-2">
          <button
            onClick={() => navigate('/')}
            className="text-xs text-stone-500 hover:text-orange-600 font-bold transition-all underline cursor-pointer"
          >
            Quay về Cổng làm bài của Thí sinh
          </button>
          <p className="text-[10px] text-stone-400 font-medium mt-4">
            © 2026 Arena Programming System. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
