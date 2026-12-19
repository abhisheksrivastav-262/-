// One kill switch for all admin-initiated hard deletion. Keep it false until
// every operation has a reviewed transactional audit path and test coverage.
export const SECURE_ADMIN_DELETIONS_ENABLED = false;
export const SECURE_PERMANENT_DELETE_ENABLED = SECURE_ADMIN_DELETIONS_ENABLED;

export const permanentDeleteDisabledMessage = 'स्थायी deletion अस्थायी रूप से बंद है। अभी Archive का उपयोग करें।';
export const adminDeletionDisabledMessage = 'स्थायी deletion अस्थायी रूप से बंद है। कोई रिकॉर्ड या मीडिया फ़ाइल नहीं हटाई गई।';

export function isActiveSuperAdmin(auth) {
  return Boolean(auth?.user && auth.active === true && auth.role === 'super_admin');
}
