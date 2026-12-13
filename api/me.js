import jwt from 'jsonwebtoken';
import { getEffectiveTier } from '../lib/accessControl.js';
import { getAuthToken } from '../lib/authToken.js';
import { handleCors } from '../lib/cors.js';

export default function handler(req, res) {
    if (handleCors(req, res)) return;
    // Cookie on the web (Vercel parses it into req.cookies), bearer token in the desktop app
    const auth_token = getAuthToken(req);

    if (!auth_token) {
        return res.json({
            isLoggedIn: false,
            paidMember: false,
            tier: 'Free',
            whitelisted: false
        });
    }

    try {
        // Verify the token signature
        const decoded = jwt.verify(auth_token, process.env.JWT_SECRET);

        const paidTiers = ["Backer", "Insider", "Founder"];
        const { tier, whitelisted } = getEffectiveTier({ name: decoded.name, baseTier: decoded.tier });
        const isPaid = paidTiers.includes(tier);
        const tierNumbers = {
            "Free": 0,
            "Backer": 1,
            "Insider": 2,
            "Founder": 3
        }

        return res.json({
            isLoggedIn: true,
            paidMember: isPaid,
            tier: tier,
            tierNumber: tierNumbers[tier] ?? 0,
            whitelisted,
            user: { fullName: decoded.name },
        });

    } catch (err) {
        // Token is invalid or expired
        return res.json({
            isLoggedIn: false,
            paidMember: false,
            tier: 'Free',
            whitelisted: false
        });
    }
}
