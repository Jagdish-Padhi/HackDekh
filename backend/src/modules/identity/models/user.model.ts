import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: [true, "Username is required"],
        unique: true,
        lowercase: true,
        trim: true,
        index: true,
    },

    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
    },

    fullName: {
        type: String,
        required: true,
        trim: true,
        index: true,
    },

    password: {
        type: String,
        required: [true, "Password is required"],
    },

    avatar: {
        type: String,
        default: '',
    },

    role: {
        type: String,
        enum: ['hacker', 'organizer', 'sponsor', 'judge', 'admin'],
        default: 'hacker',
    },

    authProvider: {
        type: String,
        enum: ['local', 'google', 'github'],
        default: 'local',
    },

    googleId: {
        type: String,
        sparse: true,
        index: true,
    },

    githubId: {
        type: String,
        sparse: true,
        index: true,
    },

    isEmailVerified: {
        type: Boolean,
        default: false,
    },

    emailVerificationToken: {
        type: String,
        index: true,
    },

    emailVerificationExpiry: {
        type: Date,
    },

    passwordResetToken: {
        type: String,
        index: true,
    },

    passwordResetExpiry: {
        type: Date,
    },

    refreshToken: {
        type: String,
    },

    preferences: {
        homeCity: { type: String, trim: true, default: '' },
        travelPreference: {
            type: String,
            enum: ['online_only', 'same_city', 'anywhere_reimbursed', 'anywhere'],
            default: 'anywhere_reimbursed',
        },
        maxTravelBudgetINR: { type: Number, min: 0, default: 2000 },
        minPrizeINR: { type: Number, min: 0, default: 0 },
        minDaysToPrepare: { type: Number, min: 0, default: 3 },
        preferredModes: { type: [String], default: [] },
        preferredPlatforms: { type: [String], default: [] },
        preferredTeamSize: { type: Number, min: 1, max: 10, default: 3 },
        skills: { type: [String], default: [] },
        emailAlertsEnabled: { type: Boolean, default: true },
        discordWebhookUrl: { type: String, trim: true, default: '' },
        telegramChatId: { type: String, trim: true, default: '' },
    },
}, { timestamps: true });

userSchema.pre("save", async function () {
    if (!this.isModified("password")) return;
    if (/^\$2[abxy]\$\d+\$[./A-Za-z0-9]{53}$/.test(this.password)) return;
    this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.isPasswordCorrect = async function (password: string): Promise<boolean> {
    return await bcrypt.compare(password, this.password);
};

userSchema.methods.generateAccessToken = function (): string {
    const secret =
        process.env.ACCESS_TOKEN_SECRET ||
        (process.env.NODE_ENV === "production"
            ? (() => { throw new Error("ACCESS_TOKEN_SECRET must be set in production"); })()
            : "fallback_access_secret_32_chars_minimum");
    const expiresIn = process.env.ACCESS_TOKEN_EXPIRY || "1d";
    return jwt.sign(
        {
            _id: this._id,
            email: this.email,
            username: this.username,
            fullName: this.fullName,
            role: this.role || 'hacker',
            authProvider: this.authProvider || 'local',
            avatar: this.avatar || '',
        },
        secret,
        ({ expiresIn: expiresIn } as any)
    );
};

userSchema.methods.generateRefreshToken = function (): string {
    const secret =
        process.env.REFRESH_TOKEN_SECRET ||
        (process.env.NODE_ENV === "production"
            ? (() => { throw new Error("REFRESH_TOKEN_SECRET must be set in production"); })()
            : "fallback_refresh_secret_32_chars_minimum");
    const secretExpiresIn = process.env.REFRESH_TOKEN_EXPIRY || "10d";
    return jwt.sign(
        {
            _id: this._id,
        },
        secret,
        ({ expiresIn: secretExpiresIn } as any)
    );
};

export default mongoose.model('User', userSchema);
