package com.kanto.config;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;

@Controller
public class SpaWebConfig {

    @RequestMapping(value = {
            "/",
            "/login",
            "/register",
            "/groups/{groupId:[\\d]+}",
            "/groups/{groupId:[\\d]+}/search",
            "/groups/{groupId:[\\d]+}/queue",
            "/groups/{groupId:[\\d]+}/games",
            "/groups/{groupId:[\\d]+}/games/password",
            "/groups/{groupId:[\\d]+}/games/impostor",
            "/groups/{groupId:[\\d]+}/games/impostor/print",
            "/equipamento/{code}",
            "/groups/{groupId:[\\d]+}/history",
            "/groups/{groupId:[\\d]+}/participants",
            "/groups/{groupId:[\\d]+}/admin",
            "/groups/{groupId:[\\d]+}/tv",
            "/tv/{groupId:[\\d]+}",
            "/profile"
    })
    public String forwardToIndex() {
        return "forward:/index.html";
    }
}
