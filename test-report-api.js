const http = require('http');

console.log('Testing report APIs...\n');

// Test 1: List reports
console.log('1. Testing GET /api/reports');
const options1 = {
  hostname: 'localhost',
  port: 3003,
  path: '/api/reports',
  method: 'GET'
};

const req1 = http.request(options1, (res) => {
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    console.log(`Status: ${res.statusCode}`);
    console.log('Response:', data);
    console.log('');
  });
});

req1.on('error', (e) => console.error(`Error: ${e.message}`));
req1.end();

// Wait a bit and test 404
setTimeout(() => {
  console.log('2. Testing GET /api/reports/nonexistent-id');
  const options2 = {
    hostname: 'localhost',
    port: 3003,
    path: '/api/reports/nonexistent-id',
    method: 'GET'
  };

  const req2 = http.request(options2, (res) => {
    let data = '';
    res.on('data', (chunk) => data += chunk);
    res.on('end', () => {
      console.log(`Status: ${res.statusCode}`);
      console.log('Response:', data);
      console.log('\nAPI test completed!');
    });
  });

  req2.on('error', (e) => console.error(`Error: ${e.message}`));
  req2.end();
}, 500);
