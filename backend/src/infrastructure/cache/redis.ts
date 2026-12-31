import "dotenv/config";
import {createClient} from "redis";

const redisClient = createClient({
    url: process.env.REDIS_URL || "redis://localhost:6379"
});

redisClient.on("error", (error) => {
    console.error("[Redis] Error:", error);
});

redisClient.on("connect", () => {
    console.log("[Redis] connecting...");
});

redisClient.on("ready", () => {
    console.log("[Redis] connected successfully");
});

export const connectRedis = async () => {
    if(!redisClient.isOpen){
        await redisClient.connect();
    }
};

export const invalidateHackathonCache = async () => {
    if (!redisClient.isOpen) return;
    try {
        const keys: string[] = [];
        for await (const keyBatch of redisClient.scanIterator({ MATCH: "hackathons:list:*", COUNT: 100 })) {
            if (Array.isArray(keyBatch)) {
                keys.push(...keyBatch);
            } else {
                keys.push(String(keyBatch));
            }
        }
        if (keys.length > 0) {
            await redisClient.del(keys);
            console.log(`[Redis] Invalidated ${keys.length} hackathon cache key(s)`);
        } else {
            console.log("[Redis] No hackathon cache keys to invalidate");
        }
    } catch (err) {
        console.warn("[Redis] Cache invalidation failed:", err);
    }
};

export default redisClient;
