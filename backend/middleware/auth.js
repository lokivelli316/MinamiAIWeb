import jwt from 'jsonwebtoken'
import { createHash, timingSafeEqual } from 'node:crypto'

const authMiddleware = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'No token provided' });
    }

    try {
        const verified = jwt.verify(token, process.env.JWT_SECRET)
        req.user = verified
        next()
    } catch (err) {
        return res.status(403).json({ error: 'Invalid token' })
    }
}

// Admin access needs ADMIN_PASSWORD to be set (12+ chars). If it is missing,
// every admin route is closed — never open. Nothing about the attempt is logged.
const digest = (s) => createHash('sha256').update(String(s)).digest()

export const adminMiddleware = (req, res, next) => {
    const expected = process.env.ADMIN_PASSWORD
    if (!expected || expected.length < 12) {
        return res.status(503).json({ error: 'Admin is disabled: set ADMIN_PASSWORD (12+ characters) on the server' })
    }
    const supplied = req.headers['x-admin-password']
    // Hash both sides so the comparison is constant-time and length-independent.
    if (typeof supplied !== 'string' || !timingSafeEqual(digest(supplied), digest(expected))) {
        return res.status(403).json({ error: 'Forbidden' })
    }
    next()
}

export default authMiddleware