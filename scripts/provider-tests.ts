import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import { publicStats } from "../lib/public-stats";

test("provider isolation, end-user requests and customer data", async () => {
    Object.assign(process.env, {
        VIRTFUSION_API_URL: "https://one.invalid/api/v1/",
        VIRTFUSION_API_TOKEN: "token",
        VISIHOST_API_URL: "https://two.invalid/",
        VISIHOST_API_KEY: "key2",
        VISIHOST_API_PASS: "pass2",
        ATEEX_API_KEY: "key3",
        ATEEX_API_PASS: "pass3",
        ATEEX_API_URL: "",
    });
    const calls: string[] = [];
    let done = true;
    let missing = false;
    axios.defaults.adapter = async (config) => {
        const { params, baseURL, url } = config;
        calls.push(url!);
        let data: unknown;
        if (baseURL === "https://one.invalid/api") {
            if (config.method === "post") throw new Error("timeout");
            const page = Number(url?.split("page=")[1]);
            data = { data: [{ id: String(page) }], meta: { last_page: 2 } };
        } else {
            const third = baseURL === "https://vps.ateex.cloud:4083";
            if (!third) assert.equal(baseURL, "https://two.invalid");
            assert.equal(params.apikey, third ? "key3" : "key2");
            assert.equal(params.apipass, third ? "pass3" : "pass2");
            assert.equal(params.svs, "71");
            assert.equal(url, "/index.php");
            if (params.act === "vpsmanage")
                data = {
                    info: {
                        vps: { vpsid: 71, ram: 1024 },
                        status: 1,
                        bandwidth: { in: { a: 1 }, out: { a: 2 } },
                    },
                };
            else if (params.act === "cpu")
                data = missing ? { error: ["disabled"] } : { cpu: { percent: "0" } };
            else if (params.act === "ram") data = { ram: { used: 512, percent: 50 } };
            else {
                if (params.act === "changepassword") {
                    assert.equal(config.method, "post");
                    const form = new URLSearchParams(config.data);
                    assert.equal(form.get("newpass"), form.get("conf"));
                } else {
                    assert.equal(params.do, 1);
                    assert.ok(["start", "restart", "stop", "poweroff"].includes(params.act));
                }
                data = done ? { done: { msg: "OK" }, status: 0 } : { status: 1 };
            }
        }
        return { data, config, status: 200, statusText: "OK", headers: {} };
    };
    const { getAdapter } = await import("../lib/providers");
    const a = getAdapter("virtfusion");
    const b = getAdapter("visihost");
    const c = getAdapter("ateex");
    assert.equal((await a.listUpstream()).length, 2);
    assert.equal((await a.power("71", "restart")).success, false);
    assert.equal(calls.filter((url) => url.endsWith("/restart")).length, 1);
    assert.equal((await b.getUpstream("71")).id, "71");
    const vm = await c.getUpstream("c:71");
    assert.equal(vm.id, "c:71");
    assert.equal(vm.state.cpuPct, 0);
    assert.equal(vm.state.memUsedMb, 512);
    assert.equal(vm.traffic.total, 3145728);
    assert.equal((await c.getCapabilities()).vnc, false);
    missing = true;
    assert.equal((await c.getState("c:71"))?.cpuPct, null);
    await assert.rejects(b.getUpstream("c:71"));
    for (const action of ["boot", "shutdown", "restart", "powerOff"] as const)
        assert.equal((await c.power("c:71", action)).success, true);
    assert.ok((await c.resetPassword("c:71")).expectedPassword);
    done = false;
    assert.equal((await c.power("c:71", "restart")).success, false);
    await assert.rejects(c.resetPassword("c:71"));
    const safe = publicStats({
        ...vm,
        node: { name: "private" },
        raw: { password: "private" },
        state: { ...vm.state, token: "private" },
    });
    assert.doesNotMatch(JSON.stringify(safe), /private|c:71|ateex|vpsid/);
});
