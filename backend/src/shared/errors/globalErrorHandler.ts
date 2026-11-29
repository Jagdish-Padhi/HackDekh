import type { ErrorRequestHandler } from "express";

type ErrorLike = {
    statusCode?: number;
    message?: string;
    name?: string;
    code?: number;
    errors?: Record<string, { message?: string }>;
    keyValue?: Record<string, unknown>;
};

export const globalErrorHandler: ErrorRequestHandler = (err, req, res, _next) => {
    const safeErr = err as ErrorLike;
    let statusCode = safeErr.statusCode || 500;
    let message = statusCode >= 500 && !(err instanceof Error && 'statusCode' in err)
        ? "Internal server error"
        : (safeErr.message || "Internal server error");

    // Handle Mongoose validation errors
    if (safeErr.name === "ValidationError" && safeErr.errors) {
        statusCode = 400;
        const messages = Object.values(safeErr.errors)
            .map((item) => item?.message)
            .filter(Boolean) as string[];
        if (messages.length) {
            message = messages.join(", ");
        }
    }

    // Handle Mongoose duplicate key error
    if (safeErr.code === 11000 && safeErr.keyValue) {
        statusCode = 409;
        const field = Object.keys(safeErr.keyValue)[0] || "Field";
        message = `${field} already exists`;
    }

    // Handle Mongoose CastError (invalid ObjectId)
    if (safeErr.name === "CastError") {
        console.error("[DEBUG] Mongoose CastError details:", err);
        statusCode = 400;
        message = "Invalid ID format";
    }

    if (statusCode >= 500) {
        console.error(`[Error ${statusCode}] ${req.method} ${req.originalUrl}:`, err);
    }

    res.status(statusCode).json({
        success: false,
        message,
    });
};