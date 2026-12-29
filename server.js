const express = require('express');
const cors = require('cors');
const path = require('path');
// const oracledb = require('oracledb');
const db = require("./db");


// const studentRouter = require("./routes/student"); // export한 걸 이렇게 담음.
const userRouter = require("./routes/user");
const feedRouter = require("./routes/feed");


const app = express();
app.use(cors());
app.use(express.json())

app.use("/uploads", express.static(path.join(__dirname, "uploads")));
// static : 외부에서 서버의 어떤 폴더를 볼 수 있게(접근 가능하게 함)
// 전체 서버에서 관리하는 거니까 해당 코드는 여기에 복붙하는 거

// ejs 설정
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '.')); // .은 경로


// 서버 시작
async function startServer() {
    await db.init(); // await은 이 작업이 끝날 때까지 기다리겠다는 의미. 그래서 다음 코드 실행하는 비동기 제어해줌.
    // await 쓸거면 함수 이름 앞에 async도 짝꿍으로 같이 써줘야 함.
    let connection = await db.getConnection();
    // studentRouter.setConnection(connection);// 1. db 보내주고
    userRouter.setConnection(connection);
    feedRouter.setConnection(connection);

    // 라우팅
    // app.use("/student", studentRouter); // 2. 주소 만들어
    app.use("/user", userRouter);
    app.use("/feed", feedRouter);


    app.listen(3000, () => {
    console.log('Server is running on port 3000');
    });
}

startServer();


