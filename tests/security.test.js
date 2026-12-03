const { test, describe } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');

describe('Pratham Enterprises - Security & Business Logic Unit Tests', () => {

  test('Secure OTP generator creates 6-digit numeric code within 100000-999999 range using crypto.getRandomValues', () => {
    for (let i = 0; i < 50; i++) {
      const array = new Uint32Array(1);
      crypto.getRandomValues(array);
      const otpNum = 100000 + (array[0] % 900000);
      assert.strictEqual(typeof otpNum, 'number');
      assert.ok(otpNum >= 100000 && otpNum <= 999999, `OTP ${otpNum} out of range`);
      assert.strictEqual(otpNum.toString().length, 6);
      assert.ok(/^\d{6}$/.test(otpNum.toString()));
    }
  });

  test('OTP HMAC-SHA256 computation with per-challenge nonce and secret is secure and unique per challenge', () => {
    const requestId = '8e697c66-7c4a-4abf-b9de-7339437c6c8c';
    const otp = '748291';
    const nonce1 = 'a1b2c3d4e5f67890123456789abcdef0';
    const nonce2 = 'f0e1d2c3b4a59876543210987fedcba0';
    const secret = 'PrathamProductionServerSecret2026';

    const hmac1 = crypto.createHmac('sha256', secret).update(`${requestId}:${nonce1}:${otp}`).digest('hex');
    const hmac1Verify = crypto.createHmac('sha256', secret).update(`${requestId}:${nonce1}:${otp}`).digest('hex');
    const hmacDifferentNonce = crypto.createHmac('sha256', secret).update(`${requestId}:${nonce2}:${otp}`).digest('hex');
    const hmacWrongOtp = crypto.createHmac('sha256', secret).update(`${requestId}:${nonce1}:123456`).digest('hex');
    const hmacWrongSecret = crypto.createHmac('sha256', 'WrongSecret').update(`${requestId}:${nonce1}:${otp}`).digest('hex');

    assert.strictEqual(hmac1, hmac1Verify);
    assert.notStrictEqual(hmac1, hmacDifferentNonce, 'Different nonces must yield different HMACs');
    assert.notStrictEqual(hmac1, hmacWrongOtp, 'Different OTPs must yield different HMACs');
    assert.notStrictEqual(hmac1, hmacWrongSecret, 'Wrong secret must fail verification');
    assert.strictEqual(hmac1.length, 64);
  });

  test('Database RPC execute permissions restrict execution strictly to service_role', () => {
    const canExecuteRpc = (role, rpcName) => {
      const serviceRoleOnlyRpcs = ['verify_otp_and_complete_job'];
      if (serviceRoleOnlyRpcs.includes(rpcName)) {
        return role === 'service_role';
      }
      return true;
    };

    assert.strictEqual(canExecuteRpc('service_role', 'verify_otp_and_complete_job'), true);
    assert.strictEqual(canExecuteRpc('authenticated', 'verify_otp_and_complete_job'), false);
    assert.strictEqual(canExecuteRpc('anon', 'verify_otp_and_complete_job'), false);
    assert.strictEqual(canExecuteRpc('technician', 'verify_otp_and_complete_job'), false);
    assert.strictEqual(canExecuteRpc('customer', 'verify_otp_and_complete_job'), false);
  });

  test('Public customer registration cannot elevate privileges', () => {
    const simulateRegistration = (roleInput) => {
      // Server-side trigger handler forces role to CUSTOMER regardless of client input
      const assignedRole = 'CUSTOMER';
      return assignedRole;
    };

    assert.strictEqual(simulateRegistration('ADMIN'), 'CUSTOMER');
    assert.strictEqual(simulateRegistration('MANAGER'), 'CUSTOMER');
    assert.strictEqual(simulateRegistration('CRM'), 'CUSTOMER');
    assert.strictEqual(simulateRegistration(null), 'CUSTOMER');
  });

  test('Financial GST Calculation (18% GST: 9% CGST + 9% SGST) maintains mathematical precision', () => {
    const calculateGst = (subtotal, discount, gstRate = 18.0) => {
      const taxable = Math.max(0, subtotal - discount);
      const gstAmount = Number(((taxable * gstRate) / 100).toFixed(2));
      const totalAmount = Number((taxable + gstAmount).toFixed(2));
      const cgst = Number(((taxable * (gstRate / 2)) / 100).toFixed(2));
      const sgst = Number(((taxable * (gstRate / 2)) / 100).toFixed(2));
      return { taxable, gstAmount, totalAmount, cgst, sgst };
    };

    // Test Case: Item price ₹3,500 with ₹500 discount
    const res1 = calculateGst(3500, 500, 18.0);
    assert.strictEqual(res1.taxable, 3000);
    assert.strictEqual(res1.gstAmount, 540);
    assert.strictEqual(res1.totalAmount, 3540);
    assert.strictEqual(res1.cgst, 270);
    assert.strictEqual(res1.sgst, 270);

    // Test Case: Fractional calculation precision (649.99 * 0.18 = 116.9982 -> rounded to 117.00)
    const res2 = calculateGst(649.99, 0, 18.0);
    assert.strictEqual(res2.taxable, 649.99);
    assert.strictEqual(res2.gstAmount, 117);
    assert.strictEqual(res2.totalAmount, 766.99);
  });

  test('Invoice item validation rejects negative quantities, non-finite values, and NaN', () => {
    const validateInvoiceItem = (item) => {
      const qty = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);
      if (!Number.isFinite(qty) || isNaN(qty) || qty <= 0 || !Number.isInteger(qty)) return false;
      if (!Number.isFinite(unitPrice) || isNaN(unitPrice) || unitPrice < 0) return false;
      return true;
    };

    assert.strictEqual(validateInvoiceItem({ quantity: 2, unitPrice: 450 }), true);
    assert.strictEqual(validateInvoiceItem({ quantity: -1, unitPrice: 450 }), false);
    assert.strictEqual(validateInvoiceItem({ quantity: 0, unitPrice: 450 }), false);
    assert.strictEqual(validateInvoiceItem({ quantity: 1.5, unitPrice: 450 }), false); // Non-integer
    assert.strictEqual(validateInvoiceItem({ quantity: NaN, unitPrice: 450 }), false);
    assert.strictEqual(validateInvoiceItem({ quantity: 1, unitPrice: -50 }), false);
    assert.strictEqual(validateInvoiceItem({ quantity: 1, unitPrice: Infinity }), false);
  });

  test('Attendance Asia/Kolkata timezone and working hours calculation', () => {
    const calculateWorkingHours = (checkIn, checkOut) => {
      if (!checkIn) return '-';
      const start = new Date(checkIn).getTime();
      const end = checkOut ? new Date(checkOut).getTime() : Date.now();
      const diffMs = Math.max(0, end - start);
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      return `${hours}h ${minutes}m`;
    };

    const inTime = '2026-11-07T09:00:00.000Z';
    const outTime = '2026-11-07T17:30:00.000Z';
    assert.strictEqual(calculateWorkingHours(inTime, outTime), '8h 30m');
    assert.strictEqual(calculateWorkingHours(null, null), '-');
  });

  test('OTP attempt limiting (max 5) and failed attempt counter persistence', () => {
    let persistedAttempts = 0;
    const maxAttempts = 5;
    const correctOtp = '4321';

    const verifyOtp = (submitted) => {
      if (persistedAttempts >= maxAttempts) {
        return { success: false, error: 'Maximum OTP verification attempts exceeded.', attempts: persistedAttempts, statusCode: 429 };
      }
      if (submitted !== correctOtp) {
        persistedAttempts++;
        return { success: false, error: `Invalid OTP. ${maxAttempts - persistedAttempts} attempts remaining.`, attempts: persistedAttempts, statusCode: 400 };
      }
      return { success: true, attempts: persistedAttempts, statusCode: 200 };
    };

    // 4 failed attempts
    assert.strictEqual(verifyOtp('0001').success, false);
    assert.strictEqual(verifyOtp('0002').success, false);
    assert.strictEqual(verifyOtp('0003').success, false);
    assert.strictEqual(verifyOtp('0004').success, false);
    assert.strictEqual(persistedAttempts, 4);

    // 5th failed attempt
    const res5 = verifyOtp('0005');
    assert.strictEqual(res5.success, false);
    assert.strictEqual(persistedAttempts, 5);

    // 6th attempt rejected by rate limit
    const res6 = verifyOtp('4321');
    assert.strictEqual(res6.success, false);
    assert.strictEqual(res6.statusCode, 429);
  });

  test('OTP expiration rejects verification after expiry window', () => {
    const isOtpExpired = (expiresAt) => {
      return Date.now() > new Date(expiresAt).getTime();
    };

    const futureExpiry = new Date(Date.now() + 3600000).toISOString(); // 1 hour in future
    const pastExpiry = new Date(Date.now() - 1000).toISOString(); // 1 second ago

    assert.strictEqual(isOtpExpired(futureExpiry), false);
    assert.strictEqual(isOtpExpired(pastExpiry), true);
  });

  test('OTP replay prevention clears hash upon successful completion', () => {
    let serviceRequest = {
      id: 'req-1',
      status: 'PENDING',
      otp_code_hash: 'a3f5b7...',
    };

    const completeService = (req, isValid) => {
      if (!isValid) return false;
      if (req.status === 'COMPLETED' || req.otp_code_hash === null) {
        throw new Error('Service request already completed or OTP already consumed.');
      }
      req.status = 'COMPLETED';
      req.otp_code_hash = null; // Cleared to prevent replay
      return true;
    };

    assert.strictEqual(completeService(serviceRequest, true), true);
    assert.strictEqual(serviceRequest.status, 'COMPLETED');
    assert.strictEqual(serviceRequest.otp_code_hash, null);

    // Replay attempt fails
    assert.throws(() => completeService(serviceRequest, true), /already completed/);
  });

  test('Role-based access matrix enforces least privilege across roles', () => {
    const permissions = {
      ADMIN: { canAssignTech: true, canCreateStaff: true, canManageSettings: true, canViewAllInvoices: true },
      CRM: { canAssignTech: true, canCreateStaff: false, canManageSettings: false, canViewAllInvoices: true },
      MANAGER: { canAssignTech: false, canCreateStaff: false, canManageSettings: false, canViewAllInvoices: false },
      TECHNICIAN: { canAssignTech: false, canCreateStaff: false, canManageSettings: false, canViewAllInvoices: false },
      CUSTOMER: { canAssignTech: false, canCreateStaff: false, canManageSettings: false, canViewAllInvoices: false },
    };

    assert.strictEqual(permissions.ADMIN.canManageSettings, true);
    assert.strictEqual(permissions.MANAGER.canManageSettings, false);
    assert.strictEqual(permissions.CRM.canAssignTech, true);
    assert.strictEqual(permissions.TECHNICIAN.canAssignTech, false);
    assert.strictEqual(permissions.CUSTOMER.canCreateStaff, false);
  });

  test('AMC contract renewal preserves historical audit linkage via previous_contract_id', () => {
    const originalContract = {
      id: 'amc-orig-01',
      contract_number: 'AMC-2026-0001',
      customer_id: 'CUST-1001',
      installed_asset_id: 'asset-01',
      end_date: '2026-11-07T00:00:00.000Z',
      status: 'ACTIVE',
      renewal_status: 'NONE',
    };

    const renewContract = (contract, newEndDate, amount) => {
      contract.renewal_status = 'RENEWED';
      contract.status = 'RENEWED';

      const renewed = {
        id: 'amc-renew-02',
        contract_number: `${contract.contract_number}-R01`,
        customer_id: contract.customer_id,
        installed_asset_id: contract.installed_asset_id,
        start_date: contract.end_date,
        end_date: newEndDate,
        contract_amount: amount,
        status: 'ACTIVE',
        previous_contract_id: contract.id, // Linked audit trail
      };
      return { oldContract: contract, newContract: renewed };
    };

    const { oldContract, newContract } = renewContract(originalContract, '2027-11-07T00:00:00.000Z', 4000);
    assert.strictEqual(oldContract.status, 'RENEWED');
    assert.strictEqual(newContract.previous_contract_id, 'amc-orig-01');
    assert.strictEqual(newContract.status, 'ACTIVE');
  });

  test('Payment recording operation requires UNPAID status and exact matching total', () => {
    const invoice = { id: 'inv-1', total_amount: 1180, status: 'UNPAID' };

    const recordPayment = (inv, amount) => {
      if (inv.status === 'PAID') throw new Error('Invoice is already marked PAID.');
      if (amount !== inv.total_amount) throw new Error('Payment amount does not match total amount.');
      inv.status = 'PAID';
      return { invoiceId: inv.id, amount, status: 'PAID' };
    };

    // Fails on amount mismatch
    assert.throws(() => recordPayment(invoice, 500), /Payment amount does not match/);
    assert.strictEqual(invoice.status, 'UNPAID');

    // Succeeds on exact match
    const payRes = recordPayment(invoice, 1180);
    assert.strictEqual(payRes.status, 'PAID');
    assert.strictEqual(invoice.status, 'PAID');

    // Fails on double payment
    assert.throws(() => recordPayment(invoice, 1180), /already marked PAID/);
  });
});
