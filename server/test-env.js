// test-env.js
require('dotenv').config();

console.log('🔐 Testing Environment Variables:');
console.log('JWT_SECRET length:', process.env.JWT_SECRET?.length);
console.log('REFRESH_TOKEN_SECRET length:', process.env.REFRESH_TOKEN_SECRET?.length);
console.log('COOKIE_SECRET length:', process.env.COOKIE_SECRET?.length);
console.log('All keys loaded:', !!(process.env.JWT_SECRET && process.env.REFRESH_TOKEN_SECRET));
